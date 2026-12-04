import type { Tone } from "./ui";

/**
 * Dependency-free SVG charts. They render on the server (no client JavaScript)
 * and use the theme tokens, so they follow light / dark automatically.
 */

const TONE_VAR: Record<Tone, string> = {
  neutral: "var(--sf-subtle)",
  info: "var(--sf-info)",
  ok: "var(--sf-ok)",
  warn: "var(--sf-warn)",
  danger: "var(--sf-danger)",
  brand: "var(--sf-brand)",
  progress: "var(--sf-progress)",
};

interface Path {
  line: string;
  area: string;
  max: number;
  min: number;
}

function buildPath(values: number[], width: number, height: number, pad: number): Path {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1e-9);
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const y = (value: number) => pad + (height - pad * 2) * (1 - (value - min) / span);
  const points = values.map((value, index) => [pad + index * step, y(value)] as const);
  const line = points
    .map(([x, py], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${py.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${points[points.length - 1][0].toFixed(1)},${height} L${points[0][0].toFixed(1)},${height} Z`;
  return { line, area, max, min };
}

function hash(values: number[]): string {
  let result = 0;
  for (const value of values) result = (result * 31 + Math.round(value)) % 1_000_003;
  return String(result);
}

/** Gradient ids end up in url(#…): keep them to characters that are safe in a fragment. */
function safeId(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "");
}

export function Sparkline({
  values,
  tone = "brand",
  id,
}: {
  values: number[];
  tone?: Tone;
  id?: string;
}) {
  if (values.length < 2) return null;
  const width = 160;
  const height = 40;
  const { line, area } = buildPath(values, width, height, 3);
  const color = TONE_VAR[tone];
  const gradientId = `spark-${safeId(id ?? hash(values))}`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-10 w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export interface AreaPoint {
  label: string;
  value: number;
}

/** Area chart with a y-axis (max / mid / 0) and three x labels. */
export function AreaChart({
  points,
  tone = "brand",
  format = (value: number) => String(Math.round(value)),
  height = 180,
}: {
  points: AreaPoint[];
  tone?: Tone;
  format?: (value: number) => string;
  height?: number;
}) {
  if (points.length < 2) {
    return <p className="px-4 py-8 text-center text-sm text-muted">Not enough data yet.</p>;
  }
  const width = 720;
  const values = points.map((point) => point.value);
  const { line, area, max } = buildPath(values, width, height, 4);
  const color = TONE_VAR[tone];
  const gradientId = `area-${hash(values)}`;
  const midLabel = points[Math.floor(points.length / 2)].label;

  return (
    <div>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <div
          className="flex flex-col justify-between text-right text-[10px] tabular-nums text-subtle"
          style={{ height }}
        >
          <span>{format(max)}</span>
          <span>{format(max / 2)}</span>
          <span>0</span>
        </div>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full"
          style={{ height }}
          role="img"
          aria-label={`Area chart, ${points.length} points, maximum ${format(max)}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.4" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={width}
              y1={height * fraction}
              y2={height * fraction}
              stroke="var(--sf-line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill={`url(#${gradientId})`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="mt-1 flex justify-between pl-9 text-[10px] text-subtle">
        <span>{points[0].label}</span>
        <span>{midLabel}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number;
  tone?: Tone;
}

/** Horizontal bars with a label and a value. */
export function BarList({ items }: { items: BarItem[] }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.label}
          className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-xs"
        >
          <span className="truncate text-muted">{item.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-elevated">
            <span
              className="block h-full rounded-full transition-all"
              style={{
                width: `${Math.max(item.value > 0 ? 4 : 0, (item.value / max) * 100)}%`,
                backgroundColor: TONE_VAR[item.tone ?? "brand"],
              }}
            />
          </span>
          <span className="text-right font-medium tabular-nums text-fg">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}
