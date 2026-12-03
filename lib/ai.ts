import { env } from "./env";
import type { AiConnection, AiProviderKind } from "./types";

/**
 * Minimal, dependency-free client for the three wire protocols used by the
 * supported AI providers. Everything is plain `fetch`, so the module works in
 * any Node.js runtime and is easy to mock in tests.
 */

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "AiError";
  }
}

const DEFAULT_BASE: Record<AiProviderKind, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
};

const DEFAULT_TIMEOUT_MS = 60_000;

export interface AiPreset {
  id: string;
  label: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  /** Where to create an API key. */
  keyUrl?: string;
  note?: string;
}

/** Ready-made provider configurations. The model can always be changed. */
export const AI_PRESETS: AiPreset[] = [
  {
    id: "freellmapi",
    label: "FreeLLMAPI (local gateway)",
    kind: "openai",
    baseUrl: "http://localhost:3001/v1",
    model: "auto",
    needsKey: true,
    keyUrl: "https://github.com/tashfeenahmed/freellmapi",
    note: "Runs on your machine and routes to the free tiers of many providers. Paste its unified key (freellmapi-…).",
  },
  {
    id: "opencode-zen",
    label: "OpenCode Zen",
    kind: "openai",
    baseUrl: "https://opencode.ai/zen/v1",
    model: "big-pickle",
    needsKey: true,
    keyUrl: "https://opencode.ai/zen",
    note: "Use an OpenAI-compatible Zen model (for example big-pickle or nemotron-3-ultra-free). Other Zen models speak different protocols.",
  },
  {
    id: "openai",
    label: "OpenAI",
    kind: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    needsKey: true,
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-haiku-5-5",
    needsKey: true,
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    kind: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-3.8-flash",
    needsKey: true,
    keyUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/auto",
    needsKey: true,
    keyUrl: "https://openrouter.ai/keys",
  },
  {
    id: "groq",
    label: "Groq",
    kind: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    needsKey: true,
    keyUrl: "https://console.groq.com/keys",
  },
  {
    id: "mistral",
    label: "Mistral",
    kind: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
    needsKey: true,
    keyUrl: "https://console.mistral.ai/api-keys",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    kind: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    needsKey: true,
    keyUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "together",
    label: "Together AI",
    kind: "openai",
    baseUrl: "https://api.together.xyz/v1",
    model: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    needsKey: true,
    keyUrl: "https://api.together.ai/settings/api-keys",
  },
  {
    id: "github-models",
    label: "GitHub Models",
    kind: "openai",
    baseUrl: "https://models.github.ai/inference",
    model: "",
    needsKey: true,
    keyUrl: "https://github.com/settings/tokens",
    note: "Use a personal access token and pick a model from the catalog (Fetch models).",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    kind: "openai",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.2",
    needsKey: false,
    note: "No key needed. Make sure Ollama is running and the model is pulled.",
  },
  {
    id: "lmstudio",
    label: "LM Studio (local)",
    kind: "openai",
    baseUrl: "http://localhost:1234/v1",
    model: "",
    needsKey: false,
    note: "Start the local server in LM Studio; the model id is the loaded model.",
  },
  {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    kind: "openai",
    baseUrl: "",
    model: "",
    needsKey: false,
    note: "Any endpoint that exposes /chat/completions and /models.",
  },
];

/**
 * Cleans a base URL: trims whitespace and trailing slashes, drops a pasted
 * endpoint path and adds the default API version when only an origin is given.
 */
export function normalizeBaseUrl(kind: AiProviderKind, input: string): string {
  const raw = (input ?? "").trim().replace(/\s+/g, "");
  if (!raw) return DEFAULT_BASE[kind];
  let url = raw.replace(/\/+$/, "");
  url = url.replace(/\/(chat\/completions|messages|models|completions)$/i, "");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new AiError(`Invalid base URL: ${input}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AiError("The base URL must start with http:// or https://");
  }
  if (parsed.pathname === "" || parsed.pathname === "/") {
    url = `${parsed.origin}${kind === "gemini" ? "/v1beta" : "/v1"}`;
  }
  return url.replace(/\/+$/, "");
}

/** "sk-abcdef…1234" — never returns the full key. */
export function maskKey(key: string): string {
  const trimmed = (key ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "•".repeat(trimmed.length);
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

/** Connection as sent to the browser: the key is replaced by a masked hint. */
export function publicConnection(connection: AiConnection) {
  return {
    id: connection.id,
    name: connection.name,
    kind: connection.kind,
    baseUrl: connection.baseUrl,
    model: connection.model,
    hasKey: Boolean(connection.apiKey),
    maskedKey: maskKey(connection.apiKey),
    createdAt: connection.createdAt,
    lastTestedAt: connection.lastTestedAt,
    lastTestOk: connection.lastTestOk,
    lastError: connection.lastError,
    fromEnv: Boolean(connection.fromEnv),
  };
}

export type PublicAiConnection = ReturnType<typeof publicConnection>;

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "the provider";
  }
}

async function request(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new AiError(`The provider did not answer within ${Math.round(timeoutMs / 1000)}s`);
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new AiError(`Could not reach ${hostOf(url)}: ${reason}`);
  }
}

async function readError(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  let message = text.slice(0, 400);
  try {
    const data = JSON.parse(text) as {
      error?: { message?: string } | string;
      message?: string;
      detail?: string;
    };
    if (typeof data.error === "string") message = data.error;
    else if (data.error?.message) message = data.error.message;
    else if (data.message) message = data.message;
    else if (data.detail) message = data.detail;
  } catch {
    // Not JSON: keep the raw text.
  }
  const status = `${response.status} ${response.statusText}`.trim();
  return message ? `${status}: ${message}` : status;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw new AiError("The provider returned an invalid JSON response");
  }
}

function textFromParts(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("");
  }
  return "";
}

/** Merges consecutive messages with the same role (required by some providers). */
function mergeTurns(messages: AiMessage[]): { role: "user" | "assistant"; content: string }[] {
  const turns: { role: "user" | "assistant"; content: string }[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    const previous = turns[turns.length - 1];
    if (previous && previous.role === message.role) {
      previous.content = `${previous.content}\n\n${message.content}`;
    } else {
      turns.push({ role: message.role, content: message.content });
    }
  }
  return turns;
}

function systemText(messages: AiMessage[]): string {
  return messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
}

function assertUsable(connection: AiConnection): void {
  if (!connection.model.trim()) {
    throw new AiError("No model is selected for this connection");
  }
}

async function chatOpenAi(
  connection: AiConnection,
  messages: AiMessage[],
  options: ChatOptions,
): Promise<string> {
  const base = normalizeBaseUrl("openai", connection.baseUrl);
  const official = hostOf(base) === "api.openai.com";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (connection.apiKey) headers.Authorization = `Bearer ${connection.apiKey}`;
  if (hostOf(base) === "openrouter.ai") {
    headers["HTTP-Referer"] = env.appUrl || "http://localhost:3000";
    headers["X-Title"] = "Shorts Flow";
  }

  // Newer OpenAI models reject temperature / max_tokens: only send them elsewhere.
  const body: Record<string, unknown> = { model: connection.model, messages };
  if (!official) {
    body.temperature = options.temperature ?? 0.7;
    body.max_tokens = options.maxTokens ?? 1500;
  }

  let response = await request(
    `${base}/chat/completions`,
    { method: "POST", headers, body: JSON.stringify(body) },
    options.timeoutMs,
  );
  if (!response.ok && response.status === 400 && !official) {
    const error = await readError(response);
    if (/max_tokens|temperature|response_format/i.test(error)) {
      response = await request(
        `${base}/chat/completions`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ model: connection.model, messages }),
        },
        options.timeoutMs,
      );
      if (!response.ok) throw new AiError(await readError(response), response.status);
    } else {
      throw new AiError(error, response.status);
    }
  } else if (!response.ok) {
    throw new AiError(await readError(response), response.status);
  }

  const data = await readJson(response);
  const choices = data.choices as { message?: { content?: unknown } }[] | undefined;
  const content = textFromParts(choices?.[0]?.message?.content).trim();
  if (!content) throw new AiError("The provider returned an empty response");
  return content;
}

async function chatAnthropic(
  connection: AiConnection,
  messages: AiMessage[],
  options: ChatOptions,
): Promise<string> {
  const base = normalizeBaseUrl("anthropic", connection.baseUrl);
  const system = systemText(messages);
  const response = await request(
    `${base}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": connection.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: connection.model,
        max_tokens: options.maxTokens ?? 1500,
        temperature: options.temperature ?? 0.7,
        ...(system ? { system } : {}),
        messages: mergeTurns(messages),
      }),
    },
    options.timeoutMs,
  );
  if (!response.ok) throw new AiError(await readError(response), response.status);
  const data = await readJson(response);
  const content = textFromParts(data.content).trim();
  if (!content) throw new AiError("The provider returned an empty response");
  return content;
}

async function chatGemini(
  connection: AiConnection,
  messages: AiMessage[],
  options: ChatOptions,
): Promise<string> {
  const base = normalizeBaseUrl("gemini", connection.baseUrl);
  const system = systemText(messages);
  const model = connection.model.replace(/^models\//, "");
  const response = await request(
    `${base}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": connection.apiKey,
      },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: mergeTurns(messages).map((turn) => ({
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: turn.content }],
        })),
        generationConfig: {
          temperature: options.temperature ?? 0.7,
          maxOutputTokens: options.maxTokens ?? 1500,
        },
      }),
    },
    options.timeoutMs,
  );
  if (!response.ok) throw new AiError(await readError(response), response.status);
  const data = await readJson(response);
  const candidates = data.candidates as
    | { content?: { parts?: { text?: string }[] } }[]
    | undefined;
  const parts = candidates?.[0]?.content?.parts ?? [];
  const content = parts.map((part) => part.text ?? "").join("").trim();
  if (!content) throw new AiError("The provider returned an empty response");
  return content;
}

/** Sends a chat request to the provider and returns the assistant's text. */
export async function chatCompletion(
  connection: AiConnection,
  messages: AiMessage[],
  options: ChatOptions = {},
): Promise<string> {
  assertUsable(connection);
  if (messages.length === 0) throw new AiError("No message to send");
  if (connection.kind === "anthropic") return chatAnthropic(connection, messages, options);
  if (connection.kind === "gemini") return chatGemini(connection, messages, options);
  return chatOpenAi(connection, messages, options);
}

/** Model ids offered by the provider (empty when it does not expose a list). */
export async function listModels(connection: AiConnection): Promise<string[]> {
  const base = normalizeBaseUrl(connection.kind, connection.baseUrl);
  let response: Response;

  if (connection.kind === "anthropic") {
    response = await request(
      `${base}/models?limit=100`,
      { headers: { "x-api-key": connection.apiKey, "anthropic-version": "2023-06-01" } },
      20_000,
    );
    if (!response.ok) throw new AiError(await readError(response), response.status);
    const data = await readJson(response);
    const items = (data.data as { id?: string }[] | undefined) ?? [];
    return [...new Set(items.map((item) => item.id ?? "").filter(Boolean))].sort();
  }

  if (connection.kind === "gemini") {
    response = await request(
      `${base}/models?pageSize=200`,
      { headers: { "x-goog-api-key": connection.apiKey } },
      20_000,
    );
    if (!response.ok) throw new AiError(await readError(response), response.status);
    const data = await readJson(response);
    const items =
      (data.models as
        | { name?: string; supportedGenerationMethods?: string[] }[]
        | undefined) ?? [];
    return [
      ...new Set(
        items
          .filter((item) => (item.supportedGenerationMethods ?? []).includes("generateContent"))
          .map((item) => (item.name ?? "").replace(/^models\//, ""))
          .filter(Boolean),
      ),
    ].sort();
  }

  response = await request(
    `${base}/models`,
    { headers: connection.apiKey ? { Authorization: `Bearer ${connection.apiKey}` } : {} },
    20_000,
  );
  if (!response.ok) throw new AiError(await readError(response), response.status);
  const data = await readJson(response);
  const items = (data.data as { id?: string }[] | undefined) ?? [];
  return [...new Set(items.map((item) => item.id ?? "").filter(Boolean))].sort();
}

export interface TestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

/** Checks credentials and reachability: lists models, or falls back to a tiny prompt. */
export async function testConnection(connection: AiConnection): Promise<TestResult> {
  if (!connection.model.trim()) {
    return { ok: false, message: "Select a model first." };
  }
  try {
    const models = await listModels(connection);
    return {
      ok: true,
      message: `Connected. ${models.length} model${models.length === 1 ? "" : "s"} available.`,
      models,
    };
  } catch (listError) {
    try {
      const reply = await chatCompletion(
        connection,
        [{ role: "user", content: "Reply with the single word: OK" }],
        { maxTokens: 16, temperature: 0, timeoutMs: 30_000 },
      );
      return { ok: true, message: `Connected (${reply.slice(0, 40).replace(/\s+/g, " ")}).` };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const listReason = listError instanceof Error ? listError.message : String(listError);
      return { ok: false, message: reason === listReason ? reason : `${reason} (models: ${listReason})` };
    }
  }
}

/**
 * Extracts the first JSON object or array from a model answer (models often
 * wrap JSON in prose or code fences).
 */
export function extractJson(text: string): unknown {
  const trimmed = (text ?? "").trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    // Fall through to a bracket scan.
  }
  const start = candidate.search(/[{[]/);
  if (start >= 0) {
    const open = candidate[start];
    const close = open === "{" ? "}" : "]";
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < candidate.length; index += 1) {
      const char = candidate[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === open) depth += 1;
      else if (char === close) {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(candidate.slice(start, index + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new AiError("The model did not return valid JSON");
}
