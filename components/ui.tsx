import type { ReactNode } from "react";
import type { PlanStatus } from "@/lib/types";

/**
 * Design-system primitives. Colours come from the semantic tokens defined in
 * app/globals.css (bg-surface, text-muted, border-line…), so every component
 * follows the light / dark theme automatically.
 */

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 sm:flex-1">
        {eyebrow ? (
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted">{eyebrow}</div>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`sf-card-shadow rounded-xl border border-line bg-surface ${className}`}>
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
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export const buttonStyles = {
  primary:
    "inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50",
  secondary:
    "inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm font-medium text-fg transition hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-50",
  ghost:
    "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-fg-soft transition hover:bg-elevated hover:text-fg disabled:cursor-not-allowed disabled:opacity-50",
  danger:
    "inline-flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger-soft transition hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-50",
  small:
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-soft transition hover:bg-elevated hover:text-fg disabled:cursor-not-allowed disabled:opacity-50",
} as const;

/** Shared form-control classes (inputs, selects, textareas). */
export const inputStyles =
  "w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-sm text-fg outline-none transition placeholder:text-subtle focus:border-brand focus:ring-2 focus:ring-brand/25 disabled:opacity-50";
export const labelStyles = "mb-1 block text-xs font-medium text-muted";

const STATUS_STYLES: Record<PlanStatus, string> = {
  draft: "bg-elevated text-muted",
  approved: "bg-info/15 text-info-soft",
  downloading: "bg-progress/15 text-progress-soft",
  cutting: "bg-progress/15 text-progress-soft",
  ready: "bg-ok/15 text-ok-soft",
  publishing: "bg-warn/15 text-warn-soft",
  published: "bg-brand/15 text-brand-soft",
  failed: "bg-danger/20 text-danger-soft",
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

export type Tone = "neutral" | "info" | "ok" | "warn" | "danger" | "brand" | "progress";

const TONE_STYLES: Record<Tone, string> = {
  neutral: "bg-elevated text-muted",
  info: "bg-info/15 text-info-soft",
  ok: "bg-ok/15 text-ok-soft",
  warn: "bg-warn/15 text-warn-soft",
  danger: "bg-danger/15 text-danger-soft",
  brand: "bg-brand/15 text-brand-soft",
  progress: "bg-progress/15 text-progress-soft",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Coloured dot used for status lines and legends. */
export function Dot({ tone = "neutral" }: { tone?: Tone }) {
  const colors: Record<Tone, string> = {
    neutral: "bg-subtle",
    info: "bg-info",
    ok: "bg-ok",
    warn: "bg-warn",
    danger: "bg-danger",
    brand: "bg-brand",
    progress: "bg-progress",
  };
  return <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${colors[tone]}`} />;
}

const ALERT_STYLES: Record<"info" | "warn" | "danger" | "ok", string> = {
  info: "border-info/30 bg-info/10 text-info-soft",
  warn: "border-warn/30 bg-warn/10 text-warn-soft",
  danger: "border-danger/30 bg-danger/10 text-danger-soft",
  ok: "border-ok/30 bg-ok/10 text-ok-soft",
};

export function Alert({
  tone = "info",
  icon,
  title,
  description,
  action,
  className = "",
}: {
  tone?: "info" | "warn" | "danger" | "ok";
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${ALERT_STYLES[tone]} ${className}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          {description ? <p className="mt-0.5 opacity-90">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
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
      {icon ? <div className="text-subtle">{icon}</div> : null}
      <p className="text-sm font-medium text-fg-soft">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function DemoBanner({ hasDemo }: { hasDemo?: boolean }) {
  return (
    <Alert
      tone="warn"
      title={
        <>
          <span className="font-semibold">Demo mode.</span> No YouTube credentials are configured,
          so sample data is shown.
        </>
      }
      description={`Connect your channel in Settings to see real data${hasDemo ? " and remove the demo plans." : "."}`}
      action={
        <a
          href="/settings"
          className="inline-flex rounded-lg border border-warn/40 px-3 py-1.5 text-xs font-medium transition hover:bg-warn/20"
        >
          Open settings
        </a>
      }
    />
  );
}
