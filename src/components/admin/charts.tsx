// Chart scaffolding for Mission Control.
//
// The shadcn ChartContainer defaults to `aspect-video`, so its height follows
// its width. Wrapping it in a fixed-height div (the old pattern) let wide
// charts overflow their card and cover the content below. ChartFrame sets the
// height on the container itself and always passes a real config, so tooltips
// and legends show proper labels and colours.

import type { ReactNode } from "react";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";

export type { ChartConfig };

export const axisTick = { fontSize: 10, fill: "var(--muted-foreground)" };
export const gridStroke = "var(--border)";

/** Props shared by every cartesian axis so charts look identical. */
export const xAxisProps = {
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
  tick: axisTick,
} as const;

export const yAxisProps = {
  tickLine: false,
  axisLine: false,
  width: 40,
  tick: axisTick,
  allowDecimals: false,
} as const;

export function ChartFrame({
  config,
  height = 220,
  className,
  children,
}: {
  config: ChartConfig;
  height?: number;
  className?: string;
  children: React.ComponentProps<typeof ChartContainer>["children"];
}) {
  return (
    <ChartContainer
      config={config}
      className={cn("aspect-auto w-full", className)}
      style={{ height }}
    >
      {children}
    </ChartContainer>
  );
}

type TooltipItem = {
  dataKey?: string | number;
  name?: string | number;
  value?: number | string | null;
  color?: string;
};

/**
 * Tooltip body that always shows the series label from the chart config and a
 * formatted value, including zero (the shadcn default hides falsy values).
 */
export function AdminTooltipContent({
  active,
  payload,
  label,
  config,
  labelFormatter,
  valueFormatter,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string | number;
  config: ChartConfig;
  labelFormatter?: (label: string | number) => ReactNode;
  valueFormatter?: (value: number | null, key: string) => ReactNode;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[9rem] border border-border bg-background px-3 py-2 text-xs shadow-xl">
      {label != null && (
        <p className="mb-1.5 font-mono text-[10px] uppercase text-foreground/60">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((item) => {
          const key = String(item.dataKey ?? item.name ?? "");
          const raw = item.value == null ? null : Number(item.value);
          return (
            <div key={key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-foreground/70">
                <span className="size-2 shrink-0" style={{ backgroundColor: item.color }} />
                {config[key]?.label ?? key}
              </span>
              <span className="font-mono tabular-nums text-foreground">
                {valueFormatter
                  ? valueFormatter(raw, key)
                  : raw == null
                    ? "—"
                    : raw.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Tooltip element wired to AdminTooltipContent. */
export function adminTooltip(
  config: ChartConfig,
  opts: {
    labelFormatter?: (label: string | number) => ReactNode;
    valueFormatter?: (value: number | null, key: string) => ReactNode;
  } = {},
) {
  return (
    <ChartTooltip
      cursor={{ fill: "var(--border)", opacity: 0.4 }}
      content={<AdminTooltipContent config={config} {...opts} />}
    />
  );
}

/** Legend element using the chart config labels. */
export function adminLegend() {
  return (
    <ChartLegend
      verticalAlign="top"
      content={<ChartLegendContent className="justify-end pb-2 font-mono text-[10px] uppercase" />}
    />
  );
}
