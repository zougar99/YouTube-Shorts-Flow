"use client";

import {
  BarChart3,
  CalendarDays,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Menu,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Tv,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { AuthMode, PlanStatus } from "@/lib/types";
import { LogoMark } from "./Logo";
import { Badge, Dot } from "./ui";
import { ThemeToggle } from "./theme";

export interface StatusSummary {
  mode: AuthMode;
  connected: boolean;
  counts: Record<PlanStatus, number>;
  scheduler: { enabled: boolean };
  ai?: { configured: boolean; name?: string };
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: "queue";
  keywords?: string;
}

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/channel", label: "Channel", icon: Tv, keywords: "videos uploads trending" },
      { href: "/analytics", label: "Analytics", icon: BarChart3, keywords: "views stats" },
    ],
  },
  {
    title: "Create",
    items: [
      { href: "/studio", label: "Clip Studio", icon: Scissors, keywords: "new clip short" },
      { href: "/queue", label: "Queue", icon: ListChecks, badge: "queue", keywords: "render publish" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, keywords: "schedule week" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { href: "/ai", label: "AI Studio", icon: Sparkles, keywords: "titles hashtags chat llm" },
      { href: "/dev", label: "Dev Agent", icon: Terminal, keywords: "claude codex opencode mcp" },
      { href: "/ideas", label: "Ideas", icon: Lightbulb, keywords: "backlog suggestions mix roadmap change" },
    ],
  },
  {
    title: "System",
    items: [{ href: "/settings", label: "Settings", icon: Settings, keywords: "youtube tools config" }],
  },
];

const MODE_LABELS: Record<AuthMode, { text: string; tone: "ok" | "info" | "warn" }> = {
  oauth: { text: "YouTube connected", tone: "ok" },
  apikey: { text: "Read-only (API key)", tone: "info" },
  demo: { text: "Demo data", tone: "warn" },
};

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const [status, setStatus] = useState<StatusSummary | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/status");
        if (!response.ok) return;
        const data = (await response.json()) as StatusSummary;
        if (active) setStatus(data);
      } catch {
        // Network hiccup: keep the last known status.
      }
    };
    void load();
    const interval = setInterval(() => void load(), 30_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const queueCount = status
    ? status.counts.approved +
      status.counts.ready +
      status.counts.downloading +
      status.counts.cutting +
      status.counts.publishing
    : 0;
  const mode = status ? MODE_LABELS[status.mode] : null;

  const openPalette = useCallback(() => {
    window.dispatchEvent(new Event("sf-palette"));
  }, []);

  const navigation = (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
      {NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-wide text-subtle">
            {section.title}
          </p>
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-elevated text-fg"
                      : "text-muted hover:bg-elevated/60 hover:text-fg"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-brand-soft" : ""}`} />
                  <span className="flex-1">{item.label}</span>
                  {item.badge === "queue" && queueCount > 0 ? (
                    <span className="rounded-full bg-line-strong px-2 py-0.5 text-xs text-fg-soft">
                      {queueCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-line p-2.5">
      <div className="rounded-lg border border-line bg-bg p-2.5">
        <div className="flex items-center justify-between gap-2">
          {mode ? (
            <Badge tone={mode.tone}>
              <Dot tone={mode.tone} />
              {mode.text}
            </Badge>
          ) : (
            <Badge>Checking…</Badge>
          )}
          <ThemeToggle />
        </div>
        <dl className="mt-2 space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-muted">Auto-publish</dt>
            <dd className={status?.scheduler.enabled ? "text-ok-soft" : "text-muted"}>
              {status ? (status.scheduler.enabled ? "on" : "off") : "…"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">AI</dt>
            <dd className="truncate text-fg-soft">
              {status?.ai ? (status.ai.configured ? status.ai.name ?? "connected" : "not set") : "…"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  const searchButton = (
    <button
      type="button"
      onClick={openPalette}
      className="flex w-full items-center gap-2 rounded-lg border border-line bg-bg px-2.5 py-2 text-sm text-muted transition hover:border-line-strong hover:text-fg"
    >
      <Search className="h-4 w-4" />
      <span className="flex-1 text-left">Search…</span>
      <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-subtle">⌘K</kbd>
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <LogoMark className="h-7 w-7" />
          Maqass
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openPalette}
            aria-label="Search"
            className="rounded-lg border border-line p-2 text-muted"
          >
            <Search className="h-5 w-5" />
          </button>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle navigation"
            className="rounded-lg border border-line p-2 text-fg-soft"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {open ? (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-line bg-surface transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="hidden items-center gap-2.5 border-b border-line px-4 py-3 lg:flex">
          <LogoMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold leading-tight tracking-tight">Maqass</p>
            <p className="truncate text-[11px] leading-tight text-muted">Long videos, cut short</p>
          </div>
        </div>
        <div className="hidden px-3 pt-3 lg:block">{searchButton}</div>
        {navigation}
        {footer}
      </aside>

      {/* Bottom tab bar on small screens. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-surface/95 px-1 py-1.5 backdrop-blur lg:hidden">
        {(
          [
            { href: "/", label: "Home", icon: LayoutDashboard },
            { href: "/channel", label: "Channel", icon: Tv },
            { href: "/studio", label: "Studio", icon: Scissors },
            { href: "/queue", label: "Queue", icon: ListChecks, badge: queueCount },
          ] as const
        ).map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
                active ? "text-brand-soft" : "text-muted"
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
              {"badge" in item && item.badge > 0 ? (
                <span className="absolute right-1.5 top-0.5 rounded-full bg-brand px-1.5 text-[10px] text-white">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-muted"
        >
          <Menu className="h-5 w-5" />
          More
        </button>
      </nav>
    </>
  );
}
