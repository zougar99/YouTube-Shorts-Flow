"use client";

import {
  BarChart3,
  CalendarDays,
  Clapperboard,
  Copy,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Loader2,
  Moon,
  Play,
  Plus,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  Tv,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "./theme";

interface Command {
  id: string;
  label: string;
  hint?: string;
  group: "Navigate" | "Actions";
  icon: LucideIcon;
  run: () => void | Promise<void>;
}

const NAVIGATION: { href: string; label: string; icon: LucideIcon; hint?: string }[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/channel", label: "Channel", icon: Tv, hint: "Your uploads and trending videos" },
  { href: "/studio", label: "Clip Studio", icon: Scissors, hint: "Create a new Short" },
  { href: "/queue", label: "Queue", icon: ListChecks, hint: "Render, schedule and publish" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, hint: "Publishing plan for the week" },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/ai", label: "AI Studio", icon: Sparkles, hint: "Titles, clip ideas and channel analyst" },
  { href: "/dev", label: "Dev Agent", icon: Terminal, hint: "Run Claude Code, Codex or OpenCode" },
  { href: "/ideas", label: "Ideas", icon: Lightbulb, hint: "Your ideas, mixed with suggestions" },
  { href: "/settings", label: "Settings", icon: Settings },
];

async function postJson(url: string, body?: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(data.error ?? `Request failed (${response.status})`));
  return data;
}

function describeTick(result: unknown): string {
  const tick = result as {
    skipped?: string;
    published?: string[];
    prepared?: string[];
    deferred?: { reason: string }[];
  };
  if (tick.skipped) return `Scheduler: skipped (${tick.skipped}).`;
  const published = tick.published?.length ?? 0;
  const prepared = tick.prepared?.length ?? 0;
  const deferred = tick.deferred?.length ?? 0;
  return `Scheduler: ${prepared} rendered, ${published} published, ${deferred} deferred.`;
}

/**
 * Command palette (Ctrl/Cmd + K): quick navigation and the most common actions.
 */
export function CommandPalette() {
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setIndex(0);
    setMessage(null);
  }, []);

  const show = useCallback(() => {
    setOpen(true);
    setQuery("");
    setIndex(0);
    setMessage(null);
  }, []);

  const run = useCallback(
    async (command: Command) => {
      if (command.group === "Navigate") {
        close();
        router.push(NAVIGATION.find((item) => item.label === command.label)?.href ?? "/");
        return;
      }
      if (command.id === "theme") {
        toggle();
        close();
        return;
      }
      setBusyId(command.id);
      setMessage(null);
      try {
        if (command.id === "scheduler") {
          setMessage(describeTick(await postJson("/api/scheduler/run")));
        } else if (command.id === "mcp-url") {
          await navigator.clipboard.writeText(`${window.location.origin}/api/mcp`);
          setMessage("MCP endpoint copied to the clipboard.");
        } else if (command.id === "demo-seed") {
          await postJson("/api/demo", { action: "seed" });
          setMessage("Demo plans loaded. Refreshing…");
          router.refresh();
        } else if (command.id === "demo-clear") {
          await postJson("/api/demo", { action: "clear" });
          setMessage("Demo plans removed. Refreshing…");
          router.refresh();
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Action failed");
      } finally {
        setBusyId(null);
      }
    },
    [close, router, toggle],
  );

  const commands = useMemo<Command[]>(
    () => [
      ...NAVIGATION.map((item) => ({
        id: `nav:${item.href}`,
        label: item.label,
        hint: item.hint,
        group: "Navigate" as const,
        icon: item.icon,
        run: () => undefined,
      })),
      {
        id: "new-clip",
        label: "New clip",
        hint: "Open the Clip Studio",
        group: "Actions",
        icon: Plus,
        run: () => undefined,
      },
      {
        id: "scheduler",
        label: "Run scheduler now",
        hint: "One tick: render approved plans, publish what is due",
        group: "Actions",
        icon: Play,
        run: () => undefined,
      },
      {
        id: "theme",
        label: theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme",
        group: "Actions",
        icon: theme === "dark" ? Sun : Moon,
        run: () => undefined,
      },
      {
        id: "mcp-url",
        label: "Copy MCP endpoint",
        hint: "For Claude Code, Codex and OpenCode",
        group: "Actions",
        icon: Copy,
        run: () => undefined,
      },
      {
        id: "demo-seed",
        label: "Load demo plans",
        group: "Actions",
        icon: Clapperboard,
        run: () => undefined,
      },
      {
        id: "demo-clear",
        label: "Remove demo plans",
        group: "Actions",
        icon: X,
        run: () => undefined,
      },
    ],
    [theme],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter(
      (command) =>
        command.label.toLowerCase().includes(needle) ||
        (command.hint?.toLowerCase().includes(needle) ?? false),
    );
  }, [commands, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else show();
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        close();
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("sf-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("sf-palette", onOpen);
    };
  }, [close, open, show]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIndex((value) => (filtered.length ? (value + 1) % filtered.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setIndex((value) => (filtered.length ? (value - 1 + filtered.length) % filtered.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const command = filtered[index];
      if (command) void run(command);
    }
  };

  const groups: ("Navigate" | "Actions")[] = ["Navigate", "Actions"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[12vh] backdrop-blur-xs"
      onClick={close}
      role="presentation"
    >
      <div
        className="sf-card-shadow w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="h-4 w-4 shrink-0 text-subtle" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search pages and actions…"
            className="w-full bg-transparent py-3 text-sm text-fg outline-none placeholder:text-subtle"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle">Esc</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">No matching command.</p>
          ) : (
            groups.map((group) => {
              const items = filtered.filter((command) => command.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-subtle">
                    {group}
                  </p>
                  {items.map((command) => {
                    const position = filtered.indexOf(command);
                    const Icon = command.icon;
                    const active = position === index;
                    return (
                      <button
                        key={command.id}
                        type="button"
                        onMouseEnter={() => setIndex(position)}
                        onClick={() => {
                          if (command.id === "new-clip") {
                            close();
                            router.push("/studio");
                            return;
                          }
                          void run(command);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition ${
                          active ? "bg-elevated text-fg" : "text-fg-soft"
                        }`}
                      >
                        {busyId === command.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-muted" />
                        ) : (
                          <Icon className="h-4 w-4 text-muted" />
                        )}
                        <span className="min-w-0 flex-1 truncate">
                          {command.label}
                          {command.hint ? (
                            <span className="ml-2 text-xs text-subtle">{command.hint}</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {message ? (
          <p className="border-t border-line bg-elevated/60 px-3 py-2 text-xs text-fg-soft">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
