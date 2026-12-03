import type { ReactNode } from "react";
import type { PlanStatus } from "@/lib/types";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-zinc-400">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-zinc-800 bg-zinc-900/50 ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-4 py-3">
      <div>
        <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-zinc-400">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export const buttonStyles = {
  primary:
    "inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50",
  secondary:
    "inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50",
  ghost:
    "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50",
  danger:
    "inline-flex items-center gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm font-medium text-red-300 transition hover:bg-red-950/70 disabled:cursor-not-allowed disabled:opacity-50",
  small:
    "inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50",
} as const;

const STATUS_STYLES: Record<PlanStatus, string> = {
  draft: "bg-zinc-800 text-zinc-300",
  approved: "bg-sky-500/15 text-sky-300",
  downloading: "bg-indigo-500/15 text-indigo-300",
  cutting: "bg-indigo-500/15 text-indigo-300",
  ready: "bg-emerald-500/15 text-emerald-300",
  publishing: "bg-amber-500/15 text-amber-300",
  published: "bg-red-500/15 text-red-300",
  failed: "bg-red-950 text-red-300",
};

export const STATUS_LABELS: Record<PlanStatus, string> = {
  draft: "Draft",
  approved: "Approved",
  downloading: "Downloading",
  cutting: "Cutting",
  ready: "Ready",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
};

export function StatusBadge({ status }: { status: PlanStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      {icon ? <div className="text-zinc-500">{icon}</div> : null}
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      {description ? <p className="max-w-md text-sm text-zinc-400">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function DemoBanner({ hasDemo }: { hasDemo?: boolean }) {
  return (
    <div className="mb-6 flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between">
      <p>
        <span className="font-semibold">Demo mode.</span> No YouTube credentials are configured, so
        sample data is shown. Connect your channel in Settings to see real data
        {hasDemo ? " and remove the demo plans." : "."}
      </p>
      <a
        href="/settings"
        className="shrink-0 rounded-lg border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-500/20"
      >
        Open settings
      </a>
    </div>
  );
}
