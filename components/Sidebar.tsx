"use client";

import {
  BarChart3,
  CalendarDays,
  Clapperboard,
  LayoutDashboard,
  ListChecks,
  Menu,
  Scissors,
  Settings,
  Tv,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuthMode, PlanStatus } from "@/lib/types";

interface StatusSummary {
  mode: AuthMode;
  connected: boolean;
  counts: Record<PlanStatus, number>;
  scheduler: { enabled: boolean };
}

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/channel", label: "Channel", icon: Tv },
  { href: "/studio", label: "Clip Studio", icon: Scissors },
  { href: "/queue", label: "Queue", icon: ListChecks, badge: true },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

const MODE_LABELS: Record<AuthMode, { text: string; className: string }> = {
  oauth: { text: "YouTube connected", className: "bg-emerald-500/15 text-emerald-300" },
  apikey: { text: "Read-only (API key)", className: "bg-sky-500/15 text-sky-300" },
  demo: { text: "Demo data", className: "bg-amber-500/15 text-amber-300" },
};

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

  const navigation = (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active
                ? "bg-zinc-800/80 text-zinc-100"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? "text-red-400" : ""}`} />
            <span className="flex-1">{item.label}</span>
            {"badge" in item && item.badge && queueCount > 0 ? (
              <span className="rounded-full bg-zinc-700 px-2 py-0.5 text-xs text-zinc-200">
                {queueCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-zinc-800 p-3">
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
              mode ? mode.className : "bg-zinc-800 text-zinc-400"
            }`}
          >
            {mode ? mode.text : "Checking…"}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-400">
          Auto-publish:{" "}
          <span className={status?.scheduler.enabled ? "text-emerald-300" : "text-zinc-300"}>
            {status ? (status.scheduler.enabled ? "on" : "off") : "…"}
          </span>
        </p>
      </div>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Clapperboard className="h-5 w-5 text-red-500" />
          Shorts Flow
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label="Toggle navigation"
          className="rounded-lg border border-zinc-800 p-2 text-zinc-300"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {open ? (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-800 bg-zinc-950 transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="hidden items-center gap-2 border-b border-zinc-800 px-5 py-4 lg:flex">
          <Clapperboard className="h-5 w-5 text-red-500" />
          <span className="font-semibold tracking-tight">Shorts Flow</span>
        </div>
        {navigation}
        {footer}
      </aside>
    </>
  );
}
