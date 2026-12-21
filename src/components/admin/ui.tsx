// Shared building blocks for Mission Control sections. Every section uses
// these instead of hand-rolled cards, banners and badges so the admin surface
// looks and behaves the same everywhere.

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Inbox, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "./format";

export type Accent = "volt" | "cyan-jolt" | "amber-spark" | "pink-shock" | "muted";

export const ACCENT_TEXT: Record<Accent, string> = {
  volt: "text-volt",
  "cyan-jolt": "text-cyan-jolt",
  "amber-spark": "text-amber-spark",
  "pink-shock": "text-pink-shock",
  muted: "text-foreground/60",
};

const ACCENT_SOFT: Record<Accent, string> = {
  volt: "border-volt/30 bg-volt/10 text-volt",
  "cyan-jolt": "border-cyan-jolt/30 bg-cyan-jolt/10 text-cyan-jolt",
  "amber-spark": "border-amber-spark/30 bg-amber-spark/10 text-amber-spark",
  "pink-shock": "border-pink-shock/30 bg-pink-shock/10 text-pink-shock",
  muted: "border-border bg-background/40 text-foreground/60",
};

const ACCENT_BAR: Record<Accent, string> = {
  volt: "bg-volt",
  "cyan-jolt": "bg-cyan-jolt",
  "amber-spark": "bg-amber-spark",
  "pink-shock": "bg-pink-shock",
  muted: "bg-foreground/30",
};

/* ------------------------------------------------------------------ */
/* Hooks                                                              */
/* ------------------------------------------------------------------ */

/** Re-renders every `intervalMs` so relative times ("12s ago") stay current. */
export function useNow(intervalMs = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Returns `value` after it has stopped changing for `delayMs`. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

/* ------------------------------------------------------------------ */
/* Layout                                                             */
/* ------------------------------------------------------------------ */

/** Row of section-level controls (filters left, refresh right). */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      {children}
    </div>
  );
}

/** Small uppercase heading that separates groups of panels. */
export function GroupHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2 pt-2">
      <h2 className="font-mono text-[11px] uppercase tracking-widest text-foreground/70">
        {title}
      </h2>
      {hint && <p className="font-mono text-[10px] uppercase text-foreground/40">{hint}</p>}
    </div>
  );
}

export function Panel({
  title,
  eyebrow,
  actions,
  children,
  className,
  bodyClassName,
  flush = false,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Remove body padding (for tables and lists that draw their own rows). */
  flush?: boolean;
}) {
  const hasHeader = title || eyebrow || actions;
  return (
    <section className={cn("min-w-0 border border-border bg-card", className)}>
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {eyebrow && (
              <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
                {eyebrow}
              </p>
            )}
            {title && (
              <h3 className="font-display text-lg italic uppercase leading-tight">{title}</h3>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(!flush && "p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Stats                                                              */
/* ------------------------------------------------------------------ */

export function StatCard({
  label,
  value,
  hint,
  accent = "volt",
  loading = false,
  delta,
  deltaLabel = "vs previous period",
  deltaUnit = "%",
  lowerIsBetter = false,
  icon: Icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: Accent;
  loading?: boolean;
  /** Percent change vs a previous period; null hides the indicator. */
  delta?: number | null;
  deltaLabel?: string;
  /** "%" for relative change, "pt" for percentage-point change of a rate. */
  deltaUnit?: "%" | "pt";
  /** Flip delta colours for metrics where a drop is good (latency, errors). */
  lowerIsBetter?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const good = delta != null && (lowerIsBetter ? delta <= 0 : delta >= 0);
  return (
    <div className="min-w-0 border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className={cn("font-mono text-[10px] uppercase tracking-widest", ACCENT_TEXT[accent])}>
          {label}
        </p>
        {Icon && <Icon className={cn("size-4 shrink-0 opacity-70", ACCENT_TEXT[accent])} />}
      </div>
      <div className="mt-2 min-h-9">
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <p className="truncate font-display text-3xl italic leading-none text-foreground tabular-nums">
            {value}
          </p>
        )}
      </div>
      {!loading && (delta != null || hint) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase">
          {delta != null && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5",
                good ? "text-volt" : "text-pink-shock",
              )}
              title={deltaLabel}
            >
              {delta >= 0 ? (
                <ArrowUpRight className="size-3" />
              ) : (
                <ArrowDownRight className="size-3" />
              )}
              {Math.abs(delta)}
              {deltaUnit === "pt" ? " pt" : "%"}
            </span>
          )}
          {hint && <span className="text-foreground/45">{hint}</span>}
        </div>
      )}
    </div>
  );
}

/** Responsive grid for StatCards. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6", className)}>
      {children}
    </div>
  );
}

/** Horizontal share bar used in breakdown tables. */
export function Meter({
  value,
  max = 100,
  accent = "volt",
  className,
}: {
  value: number | null | undefined;
  max?: number;
  accent?: Accent;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, ((value ?? 0) / max) * 100)) : 0;
  return (
    <div className={cn("h-1.5 w-full bg-background", className)}>
      <div className={cn("h-full", ACCENT_BAR[accent])} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Status & feedback                                                  */
/* ------------------------------------------------------------------ */

export function Pill({
  accent = "muted",
  children,
  className,
}: {
  accent?: Accent;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap border px-2 py-0.5 font-mono text-[10px] uppercase leading-4",
        ACCENT_SOFT[accent],
        className,
      )}
    >
      {children}
    </span>
  );
}

const SESSION_STATUS: Record<string, { label: string; accent: Accent }> = {
  lobby: { label: "Lobby", accent: "cyan-jolt" },
  active: { label: "In play", accent: "volt" },
  question_results: { label: "Results", accent: "amber-spark" },
  ended: { label: "Ended", accent: "muted" },
};

export function SessionStatusPill({ status }: { status: string }) {
  const s = SESSION_STATUS[status] ?? { label: status, accent: "muted" as Accent };
  return <Pill accent={s.accent}>{s.label}</Pill>;
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 border border-pink-shock/50 bg-pink-shock/10 px-4 py-3 font-mono text-xs uppercase text-pink-shock"
    >
      <AlertTriangle className="size-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button
          onClick={onRetry}
          className="underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-pink-shock"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  message,
  hint,
  icon: Icon = Inbox,
  className,
}: {
  message: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-4 py-10 text-center", className)}>
      <Icon className="size-6 text-foreground/25" />
      <p className="font-mono text-xs uppercase text-foreground/50">{message}</p>
      {hint && <p className="max-w-sm text-xs text-foreground/40">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                           */
/* ------------------------------------------------------------------ */

export function RefreshButton({
  onClick,
  busy,
  updatedAt,
}: {
  onClick: () => void;
  busy?: boolean;
  /** Epoch ms of the last successful load. */
  updatedAt?: number | null;
}) {
  const now = useNow(5000);
  return (
    <div className="flex items-center gap-3">
      {updatedAt != null && (
        <span className="hidden font-mono text-[10px] uppercase text-foreground/40 sm:inline">
          Updated {timeAgo(updatedAt, now)}
        </span>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="inline-flex items-center gap-2 border border-border px-3 py-1.5 font-mono text-[10px] uppercase text-foreground/70 transition-colors hover:border-volt hover:text-volt disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-volt"
      >
        <RefreshCw className={cn("size-3.5", busy && "animate-spin")} />
        {busy ? "Refreshing" : "Refresh"}
      </button>
    </div>
  );
}

/** Mutually exclusive button group (ranges, filters). */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap border border-border"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 border-r border-border px-3 py-1.5 font-mono text-[10px] uppercase transition-colors last:border-r-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-volt",
              active ? "bg-volt text-background" : "text-foreground/60 hover:text-volt",
            )}
          >
            {o.label}
            {o.count != null && (
              <span
                className={cn("tabular-nums", active ? "text-background/70" : "text-foreground/40")}
              >
                {o.count.toLocaleString()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tables                                                             */
/* ------------------------------------------------------------------ */

/** Horizontally scrollable table wrapper with shared cell styles. */
export function DataTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      {/* Font and size are set on the table (inherited), not on td, so a
          cell's own classes such as `font-sans text-sm` still win. */}
      <table
        className={cn(
          "w-full border-collapse text-left font-mono text-xs",
          "[&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-border [&_th]:bg-background/30 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-[10px] [&_th]:font-normal [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-foreground/45",
          "[&_td]:px-4 [&_td]:py-3 [&_td]:align-middle",
          "[&_tbody_tr]:border-b [&_tbody_tr]:border-border/60 [&_tbody_tr:last-child]:border-b-0",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
