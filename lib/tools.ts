import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { env } from "./env";
import type { ToolInfo, ToolsStatus } from "./types";

/**
 * Detection and execution of the external binaries used by the pipeline:
 * yt-dlp (download) and ffmpeg (cut / encode).
 */

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  onLine?: (line: string, stream: "stdout" | "stderr") => void;
}

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Spawns a process (never through a shell) and collects its output. */
export function runProcess(
  command: string,
  args: string[],
  options: RunOptions = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let stdout = "";
    let stderr = "";
    let stdoutBuffer = "";
    let stderrBuffer = "";

    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      windowsHide: true,
    });

    const flush = (
      chunk: string,
      stream: "stdout" | "stderr",
      buffer: string,
    ): string => {
      if (stream === "stdout") stdout += chunk;
      else stderr += chunk;
      if (!options.onLine) return buffer;
      let next = buffer + chunk;
      let index = next.indexOf("\n");
      while (index >= 0) {
        options.onLine(next.slice(0, index).replace(/\r$/, ""), stream);
        next = next.slice(index + 1);
        index = next.indexOf("\n");
      }
      return next;
    };

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdoutBuffer = flush(chunk, "stdout", stdoutBuffer);
    });
    child.stderr?.on("data", (chunk: string) => {
      stderrBuffer = flush(chunk, "stderr", stderrBuffer);
    });

    const timer = options.timeoutMs
      ? setTimeout(() => {
          if (settled) return;
          settled = true;
          child.kill("SIGKILL");
          reject(new Error(`${command} timed out after ${options.timeoutMs} ms`));
        }, options.timeoutMs)
      : undefined;

    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(error);
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (options.onLine) {
        if (stdoutBuffer) options.onLine(stdoutBuffer, "stdout");
        if (stderrBuffer) options.onLine(stderrBuffer, "stderr");
      }
      resolve({ code: code ?? 0, stdout, stderr });
    });
  });
}

async function tryVersion(command: string, args: string[], timeoutMs = 15_000): Promise<string | null> {
  try {
    const result = await runProcess(command, [...args, "--version"], { timeoutMs });
    if (result.code !== 0) return null;
    const version = (result.stdout || result.stderr).trim().split("\n")[0]?.trim();
    return version || "unknown";
  } catch {
    return null;
  }
}

function windowsYtdlpCandidates(): string[] {
  const home = os.homedir();
  const local = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local");
  const roaming = process.env.APPDATA ?? path.join(home, "AppData", "Roaming");
  return [
    path.join(local, "Microsoft", "WinGet", "Links", "yt-dlp.exe"),
    path.join(local, "Microsoft", "WinGet", "Packages", "yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe", "yt-dlp.exe"),
    path.join(home, "anaconda3", "Scripts", "yt-dlp.exe"),
    path.join(home, "miniconda3", "Scripts", "yt-dlp.exe"),
    path.join(local, "pipx", "venvs", "yt-dlp", "Scripts", "yt-dlp.exe"),
    path.join(roaming, "Python", "Scripts", "yt-dlp.exe"),
  ];
}

function pythonCandidates(): [string, string[]][] {
  if (process.platform === "win32") {
    return [
      ["py", ["-3"]],
      ["python", []],
    ];
  }
  return [
    ["python3", []],
    ["python", []],
  ];
}

async function detectYtdlp(): Promise<ToolInfo> {
  const missing = (error: string): ToolInfo => ({
    available: false,
    label: "yt-dlp",
    command: "",
    args: [],
    error,
  });

  if (env.ytdlpPath) {
    const version = await tryVersion(env.ytdlpPath, [], 20_000);
    return version
      ? { available: true, label: `yt-dlp (${env.ytdlpPath})`, command: env.ytdlpPath, args: [], version }
      : missing(`YTDLP_PATH is set but "${env.ytdlpPath}" could not be executed`);
  }

  const onPath = await tryVersion("yt-dlp", []);
  if (onPath) {
    return { available: true, label: "yt-dlp (PATH)", command: "yt-dlp", args: [], version: onPath };
  }

  if (process.platform === "win32") {
    for (const candidate of windowsYtdlpCandidates()) {
      if (!fs.existsSync(candidate)) continue;
      const version = await tryVersion(candidate, []);
      if (version) {
        return { available: true, label: `yt-dlp (${candidate})`, command: candidate, args: [], version };
      }
    }
  }

  if (!env.disableYtdlpPython) {
    for (const [command, prefix] of pythonCandidates()) {
      const moduleArgs = [...prefix, "-m", "yt_dlp"];
      const version = await tryVersion(command, moduleArgs);
      if (version) {
        return {
          available: true,
          label: `${command} ${moduleArgs.join(" ")}`,
          command,
          args: moduleArgs,
          version,
        };
      }
    }
  }

  if (!env.disableNpxYtdlp) {
    // Run npx through the current Node binary so no shell is involved
    // (avoids .cmd quoting issues and command injection on Windows).
    const npxCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js");
    if (fs.existsSync(npxCli)) {
      const npxArgs = [npxCli, "--yes", "yt-dlp"];
      const version = await tryVersion(process.execPath, npxArgs, 20_000);
      if (version) {
        return { available: true, label: "npx yt-dlp", command: process.execPath, args: npxArgs, version };
      }
    }
  }

  return missing(
    "yt-dlp was not found. Install it (winget install yt-dlp, brew install yt-dlp, pipx install yt-dlp) or set YTDLP_PATH.",
  );
}

async function detectFfmpeg(): Promise<ToolInfo> {
  const command = env.ffmpegPath || "ffmpeg";
  try {
    const result = await runProcess(command, ["-version"], { timeoutMs: 15_000 });
    if (result.code !== 0) {
      return {
        available: false,
        label: "ffmpeg",
        command,
        args: [],
        error: `ffmpeg exited with code ${result.code}`,
      };
    }
    const version = result.stdout.split("\n")[0]?.trim() || "unknown";
    return { available: true, label: env.ffmpegPath ? `ffmpeg (${env.ffmpegPath})` : "ffmpeg (PATH)", command, args: [], version };
  } catch {
    return {
      available: false,
      label: "ffmpeg",
      command,
      args: [],
      error: "ffmpeg was not found. Install it (winget install Gyan.FFmpeg, brew install ffmpeg, apt install ffmpeg) or set FFMPEG_PATH.",
    };
  }
}

async function hasFfmpegFilter(command: string, filter: string): Promise<boolean> {
  try {
    const result = await runProcess(command, ["-hide_banner", "-filters"], { timeoutMs: 15_000 });
    return new RegExp(`\\s${filter}\\s`).test(result.stdout);
  } catch {
    return false;
  }
}

interface ToolCache {
  at: number;
  status: ToolsStatus;
}

const globalForTools = globalThis as typeof globalThis & {
  __sfTools?: ToolCache;
  __sfToolsPending?: Promise<ToolsStatus>;
};

const TOOL_TTL_MS = 5 * 60_000;

/** Cached tool status, or null when detection has not finished yet. */
export function peekTools(): ToolsStatus | null {
  return globalForTools.__sfTools?.status ?? null;
}

export async function getTools(force = false): Promise<ToolsStatus> {
  const cachedStatus = globalForTools.__sfTools;
  if (!force && cachedStatus && Date.now() - cachedStatus.at < TOOL_TTL_MS) {
    return cachedStatus.status;
  }
  if (globalForTools.__sfToolsPending) return globalForTools.__sfToolsPending;

  const pending = (async (): Promise<ToolsStatus> => {
    const [ytdlp, ffmpeg] = await Promise.all([detectYtdlp(), detectFfmpeg()]);
    const ffmpegDrawtext = ffmpeg.available
      ? await hasFfmpegFilter(ffmpeg.command, "drawtext")
      : false;
    const ffmpegAss = ffmpeg.available ? await hasFfmpegFilter(ffmpeg.command, "ass") : false;
    const status: ToolsStatus = { ytdlp, ffmpeg, ffmpegDrawtext, ffmpegAss };
    globalForTools.__sfTools = { at: Date.now(), status };
    return status;
  })();

  globalForTools.__sfToolsPending = pending;
  try {
    return await pending;
  } finally {
    globalForTools.__sfToolsPending = undefined;
  }
}

/** Best-effort lookup of a TrueType font used to burn captions into clips. */
export function findFontFile(): string | null {
  if (env.fontPath && fs.existsSync(env.fontPath)) return env.fontPath;

  const windowsFonts = path.join(process.env.WINDIR ?? "C:\\Windows", "Fonts");
  const candidates =
    process.platform === "win32"
      ? [
          path.join(windowsFonts, "arialbd.ttf"),
          path.join(windowsFonts, "arial.ttf"),
          path.join(windowsFonts, "segoeuib.ttf"),
          path.join(windowsFonts, "segoeui.ttf"),
        ]
      : process.platform === "darwin"
        ? [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
            "/Library/Fonts/Arial.ttf",
          ]
        : [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/TTF/DejaVuSans.ttf",
            "/usr/share/fonts/noto/NotoSans-Bold.ttf",
          ];

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}
