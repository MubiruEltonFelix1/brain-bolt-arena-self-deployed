import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { logActionError } from "@/lib/errors";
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
  formatDay,
  formatDuration,
  formatHour,
  formatMs,
  formatNumber,
  formatPercent,
  humanize,
  pctChange,
} from "./format";
import {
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
import type {
  DailyStat,
  FunnelStats,
  HourStat,
  QuestionTypeStat,
  TopHost,
  TopQuiz,
} from "./data-types";

type Range = 7 | 14 | 30 | 90;
const RANGES: ReadonlyArray<{ value: Range; label: string }> = [
  { value: 7, label: "7D" },
  { value: 14, label: "14D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
];

const gamesConfig = {
  sessions: { label: "Games", color: "var(--volt)" },
  participants: { label: "Players joined", color: "var(--cyan-jolt)" },
} satisfies ChartConfig;

const answersConfig = {
  answers: { label: "Answers", color: "var(--amber-spark)" },
  avg_accuracy: { label: "Accuracy", color: "var(--volt)" },
} satisfies ChartConfig;

const registrationsConfig = {
  new_players: { label: "New players", color: "var(--pink-shock)" },
} satisfies ChartConfig;

const responseConfig = {
  avg_response_ms: { label: "Avg response", color: "var(--cyan-jolt)" },
} satisfies ChartConfig;

const hoursConfig = {
  sessions: { label: "Games started", color: "var(--volt)" },
  answers: { label: "Answers", color: "var(--cyan-jolt)" },
} satisfies ChartConfig;

const dayTooltip = { labelFormatter: (l: string | number) => formatDay(String(l)) };

/** Answer-weighted mean of a per-day average (days without answers are skipped). */
function weightedAvg(rows: DailyStat[], key: "avg_accuracy" | "avg_response_ms"): number | null {
  let num = 0;
  let den = 0;
  for (const r of rows) {
    const v = r[key];
    if (v == null || !r.answers) continue;
    num += Number(v) * Number(r.answers);
    den += Number(r.answers);
  }
  return den > 0 ? num / den : null;
}

export function AnalyticsSection() {
  const [range, setRange] = useState<Range>(30);
  // Twice the range, so the period can be compared with the one before it.
  const [series, setSeries] = useState<DailyStat[]>([]);
  const [hours, setHours] = useState<HourStat[]>([]);
  const [funnel, setFunnel] = useState<FunnelStats | null>(null);
  const [questionTypes, setQuestionTypes] = useState<QuestionTypeStat[]>([]);
  const [topQuizzes, setTopQuizzes] = useState<TopQuiz[]>([]);
  const [topHosts, setTopHosts] = useState<TopHost[]>([]);
  const [rangeLoading, setRangeLoading] = useState(true);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadSeq = useRef(0);

  const loadRange = useCallback(async (days: Range) => {
    const seq = ++loadSeq.current;
    const [ts, hr] = await Promise.all([
      supabase.rpc("admin_stats_timeseries" as never, { p_days: days * 2 } as never),
      supabase.rpc("admin_stats_hours" as never, { p_days: days } as never),
    ]);
    if (seq !== loadSeq.current) return; // a newer range was requested
    if (ts.error || hr.error) {
      if (ts.error) logActionError(ts.error, "admin_stats_timeseries");
      if (hr.error) logActionError(hr.error, "admin_stats_hours");
      setError("Some analytics failed to load.");
    }
    if (!ts.error)
      setSeries(((ts.data as unknown as DailyStat[] | null) ?? []).filter((r) => r.day));
    if (!hr.error) {
      setHours(
        ((hr.data as unknown as HourStat[] | null) ?? []).filter((r) => Number.isFinite(r.hour)),
      );
    }
    setUpdatedAt(Date.now());
  }, []);

  const loadInsights = useCallback(async () => {
    const [fn, qt, tq, th] = await Promise.all([
      supabase.rpc("admin_session_funnel" as never),
      supabase.rpc("admin_question_type_stats" as never),
      supabase.rpc("admin_top_quizzes" as never, { p_limit: 10 } as never),
      supabase.rpc("admin_top_hosts" as never, { p_limit: 10 } as never),
    ]);
    const failures = [
      [fn.error, "admin_session_funnel"],
      [qt.error, "admin_question_type_stats"],
      [tq.error, "admin_top_quizzes"],
      [th.error, "admin_top_hosts"],
    ] as const;
    for (const [e, ctx] of failures) if (e) logActionError(e, ctx);
    if (failures.some(([e]) => e)) setError("Some analytics failed to load.");
    if (!fn.error) setFunnel(((fn.data as unknown as FunnelStats[] | null) ?? [])[0] ?? null);
    if (!qt.error) {
      setQuestionTypes(
        ((qt.data as unknown as QuestionTypeStat[] | null) ?? []).filter((r) => r.question_type),
      );
    }
    if (!tq.error)
      setTopQuizzes(((tq.data as unknown as TopQuiz[] | null) ?? []).filter((r) => r.id));
    if (!th.error) {
      setTopHosts(((th.data as unknown as TopHost[] | null) ?? []).filter((r) => r.display_name));
    }
  }, []);

  useEffect(() => {
    setRangeLoading(true);
    void loadRange(range).finally(() => setRangeLoading(false));
  }, [range, loadRange]);

  useEffect(() => {
    void loadInsights().finally(() => setInsightsLoading(false));
  }, [loadInsights]);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    await Promise.all([loadRange(range), loadInsights()]);
    setRefreshing(false);
  };

  const current = useMemo(() => series.slice(-range), [series, range]);
  const previous = useMemo(
    () => (series.length >= range * 2 ? series.slice(-range * 2, -range) : []),
    [series, range],
  );

  const kpis = useMemo(() => {
    const sum = (rows: DailyStat[], k: keyof DailyStat) =>
      rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
    const metric = (k: keyof DailyStat) => {
      const c = sum(current, k);
      return { value: c, delta: previous.length ? pctChange(c, sum(previous, k)) : null };
    };
    const acc = weightedAvg(current, "avg_accuracy");
    const prevAcc = weightedAvg(previous, "avg_accuracy");
    const resp = weightedAvg(current, "avg_response_ms");
    const prevResp = weightedAvg(previous, "avg_response_ms");
    return {
      sessions: metric("sessions"),
      participants: metric("participants"),
      answers: metric("answers"),
      newPlayers: metric("new_players"),
      // Accuracy is already a rate, so compare in percentage points.
      accuracy: {
        value: acc,
        delta: acc != null && prevAcc != null ? Math.round((acc - prevAcc) * 10) / 10 : null,
      },
      response: {
        value: resp,
        delta: resp != null && prevResp != null ? pctChange(resp, prevResp) : null,
      },
    };
  }, [current, previous]);

  const hasActivity = current.some((r) => r.sessions > 0 || r.answers > 0 || r.new_players > 0);
  const deltaLabel = `vs previous ${range} days`;
  const maxHostGames = Math.max(1, ...topHosts.map((h) => Number(h.sessions)));
  const maxQuizPlays = Math.max(1, ...topQuizzes.map((q) => Number(q.plays)));

  return (
    <div className="space-y-6">
      <Toolbar>
        <Segmented ariaLabel="Date range" value={range} onChange={setRange} options={RANGES} />
        <RefreshButton onClick={() => void refresh()} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

      <GroupHeading
        title={`Last ${range} days`}
        hint={`Changes compare with the ${range} days before`}
      />

      <StatGrid>
        <StatCard
          label="Games"
          value={formatNumber(kpis.sessions.value)}
          delta={kpis.sessions.delta}
          deltaLabel={deltaLabel}
          loading={rangeLoading}
        />
        <StatCard
          label="Players joined"
          value={formatNumber(kpis.participants.value)}
          delta={kpis.participants.delta}
          deltaLabel={deltaLabel}
          accent="cyan-jolt"
          loading={rangeLoading}
        />
        <StatCard
          label="Answers"
          value={formatNumber(kpis.answers.value)}
          delta={kpis.answers.delta}
          deltaLabel={deltaLabel}
          accent="amber-spark"
          loading={rangeLoading}
        />
        <StatCard
          label="New players"
          value={formatNumber(kpis.newPlayers.value)}
          delta={kpis.newPlayers.delta}
          deltaLabel={deltaLabel}
          accent="pink-shock"
          loading={rangeLoading}
        />
        <StatCard
          label="Avg accuracy"
          value={formatPercent(kpis.accuracy.value, 1)}
          delta={kpis.accuracy.delta}
          deltaUnit="pt"
          deltaLabel={`percentage points ${deltaLabel}`}
          loading={rangeLoading}
        />
        <StatCard
          label="Avg response"
          value={formatMs(kpis.response.value)}
          delta={kpis.response.delta}
          deltaLabel={deltaLabel}
          lowerIsBetter
          accent="cyan-jolt"
          loading={rangeLoading}
        />
      </StatGrid>

      {rangeLoading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Panel key={i}>
              <TableSkeleton rows={5} />
            </Panel>
          ))}
        </div>
      ) : !hasActivity ? (
        <Panel>
          <EmptyState
            message={`No activity in the last ${range} days`}
            hint="Try a longer range."
          />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel eyebrow="Per day" title="Games & players">
              <ChartFrame config={gamesConfig}>
                <AreaChart data={current} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="fillGames" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-sessions)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--color-sessions)" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="fillPlayers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-participants)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-participants)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    {...xAxisProps}
                    tickFormatter={(v) => formatDay(String(v))}
                    minTickGap={24}
                  />
                  <YAxis {...yAxisProps} />
                  {adminTooltip(gamesConfig, dayTooltip)}
                  {adminLegend()}
                  <Area
                    dataKey="participants"
                    type="monotone"
                    stroke="var(--color-participants)"
                    strokeWidth={2}
                    fill="url(#fillPlayers)"
                  />
                  <Area
                    dataKey="sessions"
                    type="monotone"
                    stroke="var(--color-sessions)"
                    strokeWidth={2}
                    fill="url(#fillGames)"
                  />
                </AreaChart>
              </ChartFrame>
            </Panel>

            <Panel eyebrow="Per day" title="Answers & accuracy">
              <ChartFrame config={answersConfig}>
                <ComposedChart data={current} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    {...xAxisProps}
                    tickFormatter={(v) => formatDay(String(v))}
                    minTickGap={24}
                  />
                  <YAxis yAxisId="count" {...yAxisProps} />
                  <YAxis
                    yAxisId="pct"
                    orientation="right"
                    {...yAxisProps}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  {adminTooltip(answersConfig, {
                    ...dayTooltip,
                    valueFormatter: (v, key) =>
                      key === "avg_accuracy" ? formatPercent(v, 1) : formatNumber(v),
                  })}
                  {adminLegend()}
                  <Bar
                    yAxisId="count"
                    dataKey="answers"
                    fill="var(--color-answers)"
                    fillOpacity={0.8}
                    radius={[2, 2, 0, 0]}
                    maxBarSize={24}
                  />
                  <Line
                    yAxisId="pct"
                    dataKey="avg_accuracy"
                    type="monotone"
                    stroke="var(--color-avg_accuracy)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </ComposedChart>
              </ChartFrame>
            </Panel>

            <Panel eyebrow="Per day" title="New registrations">
              <ChartFrame config={registrationsConfig}>
                <BarChart data={current} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    {...xAxisProps}
                    tickFormatter={(v) => formatDay(String(v))}
                    minTickGap={24}
                  />
                  <YAxis {...yAxisProps} />
                  {adminTooltip(registrationsConfig, dayTooltip)}
                  <Bar
                    dataKey="new_players"
                    fill="var(--color-new_players)"
                    fillOpacity={0.85}
                    radius={[2, 2, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ChartFrame>
            </Panel>

            <Panel eyebrow="Per day · lower is faster" title="Average response time">
              <ChartFrame config={responseConfig}>
                <LineChart data={current} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    {...xAxisProps}
                    tickFormatter={(v) => formatDay(String(v))}
                    minTickGap={24}
                  />
                  <YAxis {...yAxisProps} width={44} tickFormatter={(v) => formatMs(Number(v))} />
                  {adminTooltip(responseConfig, {
                    ...dayTooltip,
                    valueFormatter: (v) => formatMs(v),
                  })}
                  <Line
                    dataKey="avg_response_ms"
                    type="monotone"
                    stroke="var(--color-avg_response_ms)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ChartFrame>
            </Panel>
          </div>

          <Panel eyebrow={`Hour of day (UTC) · last ${range} days`} title="Peak hours">
            <ChartFrame config={hoursConfig} height={240}>
              <ComposedChart data={hours} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                <XAxis
                  dataKey="hour"
                  {...xAxisProps}
                  tickFormatter={(v) => formatHour(Number(v))}
                  interval={2}
                />
                <YAxis yAxisId="sessions" {...yAxisProps} />
                <YAxis yAxisId="answers" orientation="right" {...yAxisProps} />
                {adminTooltip(hoursConfig, {
                  labelFormatter: (l) =>
                    `${formatHour(Number(l))}–${formatHour((Number(l) + 1) % 24)} UTC`,
                })}
                {adminLegend()}
                <Bar
                  yAxisId="sessions"
                  dataKey="sessions"
                  fill="var(--color-sessions)"
                  fillOpacity={0.85}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={28}
                />
                <Line
                  yAxisId="answers"
                  dataKey="answers"
                  type="monotone"
                  stroke="var(--color-answers)"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ChartFrame>
          </Panel>
        </>
      )}

      <GroupHeading title="All time" hint="Not affected by the date range" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel eyebrow="Game funnel" title="Completion">
          {insightsLoading ? (
            <TableSkeleton rows={3} />
          ) : !funnel || !funnel.total_sessions ? (
            <EmptyState message="No games yet" />
          ) : (
            <div className="space-y-5">
              <div>
                <p className="font-display text-5xl italic leading-none text-volt">
                  {formatPercent(funnel.completion_rate, 1)}
                </p>
                <p className="mt-2 font-mono text-[10px] uppercase text-foreground/50">
                  {formatNumber(funnel.completed_sessions)} of {formatNumber(funnel.total_sessions)}{" "}
                  games reached the end
                </p>
                <Meter value={funnel.completion_rate} className="mt-3" />
              </div>
              <dl className="grid grid-cols-3 gap-3 border-t border-border pt-4">
                <FunnelStat
                  label="Not finished"
                  value={formatNumber(funnel.abandoned_sessions)}
                  tone="text-pink-shock"
                  hint="includes live games"
                />
                <FunnelStat
                  label="Avg players"
                  value={formatNumber(funnel.avg_session_size)}
                  tone="text-cyan-jolt"
                />
                <FunnelStat
                  label="Avg length"
                  value={formatDuration(funnel.avg_duration_seconds)}
                  tone="text-amber-spark"
                  hint="first to last answer"
                />
              </dl>
            </div>
          )}
        </Panel>

        <Panel eyebrow="Correct answers by type" title="Question-type accuracy">
          {insightsLoading ? (
            <TableSkeleton rows={4} />
          ) : questionTypes.length === 0 ? (
            <EmptyState message="No answers yet" />
          ) : (
            <ul className="space-y-3">
              {questionTypes.map((qt) => (
                <li key={qt.question_type}>
                  <div className="flex justify-between gap-3 font-mono text-[11px] uppercase">
                    <span className="truncate text-foreground/80">
                      {humanize(qt.question_type)}
                    </span>
                    <span className="shrink-0 tabular-nums text-foreground/50">
                      {formatPercent(qt.accuracy, 1)} · {formatNumber(qt.answers)} answers
                    </span>
                  </div>
                  <Meter value={qt.accuracy} className="mt-1.5" />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel eyebrow="Most played" title="Top quizzes" flush>
          {insightsLoading ? (
            <TableSkeleton rows={5} />
          ) : topQuizzes.length === 0 ? (
            <EmptyState message="No plays yet" />
          ) : (
            <ol className="divide-y divide-border">
              {topQuizzes.map((q, i) => (
                <li key={q.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 shrink-0 font-display text-lg italic text-volt">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm">{q.title}</p>
                      {q.arena_publication_status === "published" &&
                        q.arena_admin_status === "visible" && <Pill accent="volt">Arena</Pill>}
                    </div>
                    <Meter value={Number(q.plays)} max={maxQuizPlays} className="mt-1.5" />
                    {(q.avg_score != null || q.avg_accuracy != null) && (
                      <p className="mt-1 font-mono text-[10px] uppercase text-foreground/45">
                        Arena avg {formatNumber(q.avg_score)} pts ·{" "}
                        {formatPercent(q.avg_accuracy, 1)} correct
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-foreground/70">
                    {formatNumber(q.plays)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel eyebrow="Most games hosted" title="Top hosts" flush>
          {insightsLoading ? (
            <TableSkeleton rows={5} />
          ) : topHosts.length === 0 ? (
            <EmptyState message="No games yet" />
          ) : (
            <ol className="divide-y divide-border">
              {topHosts.map((h, i) => (
                <li key={`${h.display_name}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 shrink-0 font-display text-lg italic text-cyan-jolt">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{h.display_name}</p>
                    <Meter
                      value={Number(h.sessions)}
                      max={maxHostGames}
                      accent="cyan-jolt"
                      className="mt-1.5"
                    />
                  </div>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-foreground/70">
                    {formatNumber(h.sessions)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}

function FunnelStat({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] uppercase text-foreground/50">{label}</dt>
      <dd className={`mt-1 font-display text-2xl italic ${tone}`}>{value}</dd>
      {hint && <dd className="font-mono text-[9px] uppercase text-foreground/35">{hint}</dd>}
    </div>
  );
}
