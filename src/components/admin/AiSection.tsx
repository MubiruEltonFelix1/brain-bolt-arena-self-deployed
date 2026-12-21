import { useCallback, useEffect, useRef, useState } from "react";
import { Power, ShieldAlert, ShieldCheck } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { logActionError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  adminAiStats,
  adminAiUsageLog,
  adminAiKillSwitch,
  adminAiKillSwitchState,
} from "@/lib/api/ai.functions";
import {
  ChartFrame,
  adminLegend,
  adminTooltip,
  gridStroke,
  xAxisProps,
  yAxisProps,
  type ChartConfig,
} from "./charts";
import {
  formatDateTime,
  formatDay,
  formatMs,
  formatNumber,
  formatPercent,
  formatUsd,
  humanize,
  plural,
  timeAgo,
} from "./format";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  GroupHeading,
  Meter,
  Panel,
  Pill,
  RefreshButton,
  Segmented,
  StatCard,
  StatGrid,
  TableSkeleton,
  Toolbar,
} from "./ui";
import { useAdminDialogs } from "./dialogs";

type Stats = NonNullable<Awaited<ReturnType<typeof adminAiStats>>["stats"]>;
type LogRow = NonNullable<Awaited<ReturnType<typeof adminAiUsageLog>>["rows"]>[number];
type KillState = NonNullable<Awaited<ReturnType<typeof adminAiKillSwitchState>>["state"]>;

type Range = 7 | 30 | 90 | "all";
const RANGES: ReadonlyArray<{ value: Range; label: string }> = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
  { value: "all", label: "All time" },
];

const dailyConfig = {
  success: { label: "Succeeded", color: "var(--volt)" },
  failed: { label: "Failed", color: "var(--pink-shock)" },
  costUsd: { label: "Cost", color: "var(--amber-spark)" },
} satisfies ChartConfig;

function userName(displayName: string | null, id: string) {
  return displayName ?? `User ${id.slice(0, 8)}`;
}

export function AiSection() {
  const { confirm, dialogs } = useAdminDialogs();
  const [range, setRange] = useState<Range>(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<LogRow[]>([]);
  const [logFilter, setLogFilter] = useState<"all" | "failed">("all");
  const [kill, setKill] = useState<KillState | null>(null);
  const [killError, setKillError] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [logLoading, setLogLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const statsSeq = useRef(0);

  const loadKill = useCallback(async () => {
    try {
      const res = await adminAiKillSwitchState({});
      if (res.error || !res.state) {
        logActionError(res.error, "admin_ai_kill_switch_state");
        setKillError(true);
        return;
      }
      setKillError(false);
      setKill(res.state);
    } catch (err) {
      logActionError(err, "admin_ai_kill_switch_state");
      setKillError(true);
    }
  }, []);

  const loadStats = useCallback(async (r: Range) => {
    const seq = ++statsSeq.current;
    try {
      const res = await adminAiStats({ data: { days: r === "all" ? null : r } });
      if (seq !== statsSeq.current) return;
      if (res.error || !res.stats) {
        logActionError(res.error, "admin_ai_stats");
        setError("AI usage statistics failed to load.");
        return;
      }
      setStats(res.stats);
      setUpdatedAt(Date.now());
    } catch (err) {
      logActionError(err, "admin_ai_stats");
      setError("AI usage statistics failed to load.");
    }
  }, []);

  const loadLog = useCallback(async (status: "all" | "failed") => {
    try {
      const res = await adminAiUsageLog({ data: { limit: 50, status } });
      if (res.error || !res.rows) {
        logActionError(res.error, "admin_ai_usage_log");
        setError("The usage log failed to load.");
        return;
      }
      setRows(res.rows);
    } catch (err) {
      logActionError(err, "admin_ai_usage_log");
      setError("The usage log failed to load.");
    }
  }, []);

  useEffect(() => {
    void loadKill();
  }, [loadKill]);

  useEffect(() => {
    setStatsLoading(true);
    void loadStats(range).finally(() => setStatsLoading(false));
  }, [range, loadStats]);

  useEffect(() => {
    setLogLoading(true);
    void loadLog(logFilter).finally(() => setLogLoading(false));
  }, [logFilter, loadLog]);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    await Promise.all([loadKill(), loadStats(range), loadLog(logFilter)]);
    setRefreshing(false);
  };

  const toggleKillSwitch = async () => {
    if (!kill || toggling) return;
    const turningOn = !kill.enabled;
    const ok = await confirm(
      turningOn
        ? {
            title: "Turn on the AI kill switch?",
            description:
              "All AI question generation stops immediately, before any provider call. Hosts will see an error until you turn it off.",
            confirmLabel: "Block AI generation",
            destructive: true,
          }
        : {
            title: "Turn off the AI kill switch?",
            description:
              "AI question generation resumes for all hosts, and provider costs start again.",
            confirmLabel: "Resume AI generation",
          },
    );
    if (!ok) return;
    setToggling(true);
    try {
      const res = await adminAiKillSwitch({ data: { enabled: turningOn } });
      if (res.error || res.enabled == null) {
        logActionError(res.error, "admin_ai_kill_switch");
        toast.error("Could not change the kill switch. Nothing was changed.");
        return;
      }
      toast.success(turningOn ? "AI generation blocked" : "AI generation resumed");
      await Promise.all([loadKill(), loadLog(logFilter)]);
    } catch (err) {
      logActionError(err, "admin_ai_kill_switch");
      toast.error("Could not change the kill switch. Nothing was changed.");
    } finally {
      setToggling(false);
    }
  };

  const successRate =
    stats && stats.totalCalls > 0 ? (stats.successCalls / stats.totalCalls) * 100 : null;
  const rangeLabel = range === "all" ? "all time" : `last ${range} days`;
  const maxCapCost = Math.max(0, ...(stats?.byCapability.map((c) => c.costUsd) ?? []));
  const maxModelCalls = Math.max(1, ...(stats?.byModel.map((m) => m.calls) ?? []));

  return (
    <div className="space-y-6">
      {dialogs}

      <KillSwitchPanel
        state={kill}
        failed={killError}
        toggling={toggling}
        onToggle={() => void toggleKillSwitch()}
        onRetry={() => void loadKill()}
      />

      <Toolbar>
        <Segmented ariaLabel="Date range" value={range} onChange={setRange} options={RANGES} />
        <RefreshButton onClick={() => void refresh()} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

      <StatGrid>
        <StatCard
          label="Generations"
          value={formatNumber(stats?.totalCalls)}
          hint={rangeLabel}
          loading={statsLoading}
        />
        <StatCard
          label="Success rate"
          value={formatPercent(successRate, 1)}
          hint={stats ? `${formatNumber(stats.failedCalls)} failed` : undefined}
          accent={successRate == null || successRate >= 90 ? "volt" : "amber-spark"}
          loading={statsLoading}
        />
        <StatCard
          label="Estimated cost"
          value={formatUsd(stats?.totalCostUsd)}
          hint={
            stats && stats.totalCalls > 0
              ? `${formatUsd(stats.totalCostUsd / stats.totalCalls)} per call`
              : undefined
          }
          accent="amber-spark"
          loading={statsLoading}
        />
        <StatCard
          label="Input tokens"
          value={formatNumber(stats?.totalInputTokens)}
          accent="cyan-jolt"
          loading={statsLoading}
        />
        <StatCard
          label="Output tokens"
          value={formatNumber(stats?.totalOutputTokens)}
          accent="cyan-jolt"
          loading={statsLoading}
        />
        <StatCard
          label="Avg latency"
          value={formatMs(stats?.avgLatencyMs)}
          hint="per provider call"
          accent="muted"
          loading={statsLoading}
        />
      </StatGrid>

      {stats?.truncated && (
        <p className="font-mono text-[10px] uppercase text-amber-spark">
          Very large range: totals cover the most recent 50,000 calls only.
        </p>
      )}

      <Panel
        eyebrow={
          range === "all" || range === 90
            ? `Per day (UTC) · last ${stats?.dailyDays ?? 90} days`
            : `Per day (UTC) · ${rangeLabel}`
        }
        title="Usage over time"
      >
        {statsLoading ? (
          <TableSkeleton rows={5} />
        ) : !stats || stats.totalCalls === 0 ? (
          <EmptyState message={`No AI usage in the ${rangeLabel}`} />
        ) : (
          <ChartFrame config={dailyConfig} height={240}>
            <ComposedChart data={stats.daily} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
              <XAxis
                dataKey="day"
                {...xAxisProps}
                tickFormatter={(v) => formatDay(String(v))}
                minTickGap={24}
              />
              <YAxis yAxisId="calls" {...yAxisProps} />
              <YAxis
                yAxisId="cost"
                orientation="right"
                {...yAxisProps}
                allowDecimals
                width={48}
                tickFormatter={(v) => formatUsd(Number(v))}
              />
              {adminTooltip(dailyConfig, {
                labelFormatter: (l) => formatDay(String(l)),
                valueFormatter: (v, key) => (key === "costUsd" ? formatUsd(v) : formatNumber(v)),
              })}
              {adminLegend()}
              <Bar
                yAxisId="calls"
                dataKey="success"
                stackId="calls"
                fill="var(--color-success)"
                fillOpacity={0.85}
                maxBarSize={24}
              />
              <Bar
                yAxisId="calls"
                dataKey="failed"
                stackId="calls"
                fill="var(--color-failed)"
                fillOpacity={0.85}
                radius={[2, 2, 0, 0]}
                maxBarSize={24}
              />
              <Line
                yAxisId="cost"
                dataKey="costUsd"
                type="monotone"
                stroke="var(--color-costUsd)"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ChartFrame>
        )}
      </Panel>

      <GroupHeading title="Breakdown" hint={rangeLabel} />

      <Panel eyebrow="Where the calls and cost come from" title="By feature" flush>
        {statsLoading ? (
          <TableSkeleton rows={3} />
        ) : !stats || stats.byCapability.length === 0 ? (
          <EmptyState message="No AI usage yet" />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Feature</th>
                <th className="text-right">Calls</th>
                <th className="text-right">Success</th>
                <th className="text-right">Avg latency</th>
                <th className="text-right">Tokens in / out</th>
                <th className="text-right">Cost</th>
                <th className="w-40">Share of cost</th>
              </tr>
            </thead>
            <tbody>
              {stats.byCapability.map((c) => {
                const rate = c.calls > 0 ? (c.success / c.calls) * 100 : null;
                return (
                  <tr key={c.capability}>
                    <td className="font-sans text-sm">
                      {humanize(c.capability)}
                      <span className="block font-mono text-[10px] text-foreground/40">
                        {c.capability}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{formatNumber(c.calls)}</td>
                    <td
                      className={cn(
                        "text-right tabular-nums",
                        rate != null && rate < 90 && "text-amber-spark",
                      )}
                    >
                      {formatPercent(rate, 0)}
                      {c.failed > 0 && (
                        <span className="block text-[10px] text-pink-shock">
                          {formatNumber(c.failed)} failed
                        </span>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{formatMs(c.avgLatencyMs)}</td>
                    <td className="whitespace-nowrap text-right tabular-nums text-foreground/70">
                      {formatNumber(c.inputTokens)} / {formatNumber(c.outputTokens)}
                    </td>
                    <td className="text-right tabular-nums text-amber-spark">
                      {formatUsd(c.costUsd)}
                    </td>
                    <td>
                      <Meter value={c.costUsd} max={maxCapCost || 1} accent="amber-spark" />
                      <span className="mt-1 block text-[10px] text-foreground/40">
                        {stats.totalCostUsd > 0
                          ? formatPercent((c.costUsd / stats.totalCostUsd) * 100)
                          : "—"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel eyebrow="Volume and cost" title="By model" flush>
          {statsLoading ? (
            <TableSkeleton rows={3} />
          ) : !stats || stats.byModel.length === 0 ? (
            <EmptyState message="No AI usage yet" />
          ) : (
            <ul className="divide-y divide-border">
              {stats.byModel.map((m) => (
                <li key={m.model} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate font-mono text-xs" title={m.model}>
                      {m.model}
                    </p>
                    <p className="shrink-0 font-mono text-xs tabular-nums text-amber-spark">
                      {formatUsd(m.costUsd)}
                    </p>
                  </div>
                  <Meter value={m.calls} max={maxModelCalls} accent="cyan-jolt" className="mt-2" />
                  <p className="mt-1 font-mono text-[10px] uppercase text-foreground/45">
                    {plural(m.calls, "call")} ·{" "}
                    {formatPercent(m.calls ? (m.success / m.calls) * 100 : null)} ok
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel eyebrow="By number of calls" title="Top users" flush>
          {statsLoading ? (
            <TableSkeleton rows={4} />
          ) : !stats || stats.topUsers.length === 0 ? (
            <EmptyState message="No AI usage yet" />
          ) : (
            <ol className="divide-y divide-border">
              {stats.topUsers.map((u, i) => (
                <li key={u.principalId} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-5 shrink-0 font-display text-base italic text-volt">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{userName(u.displayName, u.principalId)}</p>
                    <p className="font-mono text-[10px] uppercase text-foreground/45">
                      {plural(u.calls, "call")}
                      {u.failed > 0 && ` · ${formatNumber(u.failed)} failed`}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-amber-spark">
                    {formatUsd(u.costUsd)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel eyebrow="Failed calls by reason" title="Errors" flush>
          {statsLoading ? (
            <TableSkeleton rows={3} />
          ) : !stats || stats.byErrorKind.length === 0 ? (
            <EmptyState message="No failed calls" icon={ShieldCheck} />
          ) : (
            <ul className="divide-y divide-border">
              {stats.byErrorKind.map((e) => (
                <li key={e.errorKind} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-mono text-xs uppercase">{humanize(e.errorKind)}</p>
                    <p className="font-mono text-xs tabular-nums text-pink-shock">
                      {formatNumber(e.count)}
                    </p>
                  </div>
                  <Meter
                    value={e.count}
                    max={stats.failedCalls || 1}
                    accent="pink-shock"
                    className="mt-2"
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        eyebrow="Most recent 50 entries"
        title="Usage log"
        actions={
          <Segmented
            ariaLabel="Log filter"
            value={logFilter}
            onChange={setLogFilter}
            options={[
              { value: "all", label: "All" },
              { value: "failed", label: "Failed only" },
            ]}
          />
        }
        flush
      >
        {logLoading ? (
          <TableSkeleton rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            message={logFilter === "failed" ? "No failed calls" : "No AI usage recorded yet"}
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Feature</th>
                <th>Model</th>
                <th className="text-right">Latency</th>
                <th className="text-right">Cost</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.kind === "kill_switch" ? (
                  <tr key={row.id} className="bg-pink-shock/5">
                    <td className="whitespace-nowrap text-foreground/60">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="max-w-[180px] truncate font-sans text-sm">
                      {userName(row.display_name, row.user_id)}
                    </td>
                    <td colSpan={4} className="text-pink-shock">
                      Kill switch turned {row.kill_switch_enabled ? "on" : "off"}
                    </td>
                    <td className="text-right">
                      <Pill accent={row.kill_switch_enabled ? "pink-shock" : "volt"}>
                        {row.kill_switch_enabled ? "Blocked" : "Resumed"}
                      </Pill>
                    </td>
                  </tr>
                ) : (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-foreground/60">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="max-w-[180px] truncate font-sans text-sm">
                      {userName(row.display_name, row.user_id)}
                    </td>
                    <td className="whitespace-nowrap">{humanize(row.capability)}</td>
                    <td className="max-w-[200px] truncate text-foreground/60" title={row.model}>
                      {row.model}
                    </td>
                    <td className="text-right tabular-nums text-foreground/70">
                      {formatMs(row.latency_ms || null)}
                    </td>
                    <td className="text-right tabular-nums">{formatUsd(row.estimated_cost_usd)}</td>
                    <td className="text-right">
                      <Pill accent={row.success ? "volt" : "pink-shock"}>
                        {row.success ? "OK" : humanize(row.error_kind ?? "error")}
                      </Pill>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </DataTable>
        )}
      </Panel>
    </div>
  );
}

function KillSwitchPanel({
  state,
  failed,
  toggling,
  onToggle,
  onRetry,
}: {
  state: KillState | null;
  failed: boolean;
  toggling: boolean;
  onToggle: () => void;
  onRetry: () => void;
}) {
  if (failed && !state) {
    return (
      <ErrorBanner
        message="Kill switch state could not be loaded, so it cannot be changed right now."
        onRetry={onRetry}
      />
    );
  }

  const on = state?.enabled === true;
  return (
    <section
      className={cn(
        "flex flex-wrap items-center gap-4 border px-4 py-4",
        on ? "border-pink-shock/60 bg-pink-shock/10" : "border-volt/30 bg-card",
      )}
      aria-live="polite"
    >
      {on ? (
        <ShieldAlert className="size-8 shrink-0 text-pink-shock" />
      ) : (
        <ShieldCheck className="size-8 shrink-0 text-volt" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
          Emergency kill switch
        </p>
        <p
          className={cn(
            "font-display text-2xl italic uppercase",
            on ? "text-pink-shock" : "text-foreground",
          )}
        >
          {state == null
            ? "Checking…"
            : on
              ? "AI generation is blocked"
              : "AI generation is running"}
        </p>
        <p className="text-xs text-foreground/55">
          {state?.changedAt
            ? `Last changed ${timeAgo(state.changedAt)}${state.changedBy ? ` by ${state.changedBy}` : ""}. `
            : "Never changed. "}
          When on, requests are refused before any provider call, so no tokens are spent.
        </p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={state == null || toggling}
        className={cn(
          "inline-flex items-center gap-2 px-5 py-2.5 font-display text-base uppercase italic transition-colors disabled:opacity-50 skew-cta",
          on
            ? "bg-volt text-background hover:bg-volt/90"
            : "border border-pink-shock text-pink-shock hover:bg-pink-shock hover:text-background",
        )}
      >
        <Power className="size-4" />
        {toggling ? "Updating…" : on ? "Resume AI" : "Block AI"}
      </button>
    </section>
  );
}
