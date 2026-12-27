import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  Hourglass,
  Radio,
  Snowflake,
  UserPlus,
} from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { logActionError } from "@/lib/errors";
import { adminAiKillSwitchState, adminHealthOverview } from "@/lib/api/ai.functions";
import { cn } from "@/lib/utils";
import {
  ChartFrame,
  adminLegend,
  adminTooltip,
  gridStroke,
  xAxisProps,
  yAxisProps,
  type ChartConfig,
} from "./charts";
import { formatDay, formatNumber, pctChange, plural, timeAgo } from "./format";
import {
  EmptyState,
  ErrorBanner,
  Panel,
  RefreshButton,
  SessionStatusPill,
  StatCard,
  StatGrid,
  TableSkeleton,
  Toolbar,
  useNow,
  type Accent,
} from "./ui";
import { type SectionKey, sectionSearch } from "./types";
import type { DailyStat, LiveSession, PlatformStats } from "./data-types";

const activityConfig = {
  sessions: { label: "Games", color: "var(--volt)" },
  participants: { label: "Players joined", color: "var(--cyan-jolt)" },
} satisfies ChartConfig;

type HealthCounts = { stuckLobby: number; frozenActive: number };

export function OverviewSection() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [series, setSeries] = useState<DailyStat[]>([]);
  const [totals, setTotals] = useState<{ sessions: number | null; answers: number | null }>({
    sessions: null,
    answers: null,
  });
  const [live, setLive] = useState<LiveSession[]>([]);
  const [health, setHealth] = useState<HealthCounts | null>(null);
  const [killSwitchOn, setKillSwitchOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [statsRes, seriesRes, sessionsRes, answersRes, liveRes, healthRes, killRes] =
        await Promise.all([
          supabase.rpc("admin_platform_stats"),
          supabase.rpc("admin_stats_timeseries" as never, { p_days: 14 } as never),
          supabase.from("sessions").select("id", { head: true, count: "exact" }),
          supabase.from("answers").select("id", { head: true, count: "exact" }),
          supabase.rpc("admin_live_sessions" as never),
          adminHealthOverview({}).catch((e: unknown) => ({ error: e, overview: null })),
          adminAiKillSwitchState({}).catch((e: unknown) => ({ error: e, state: null })),
        ]);

      if (statsRes.error) {
        logActionError(statsRes.error, "admin_platform_stats");
        setError("Platform stats failed to load.");
      } else {
        setStats(((statsRes.data as unknown as PlatformStats[] | null) ?? [])[0] ?? null);
      }
      if (seriesRes.error) logActionError(seriesRes.error, "admin_stats_timeseries");
      else
        setSeries(((seriesRes.data as unknown as DailyStat[] | null) ?? []).filter((r) => r.day));
      setTotals({ sessions: sessionsRes.count ?? null, answers: answersRes.count ?? null });
      if (liveRes.error) logActionError(liveRes.error, "admin_live_sessions");
      else setLive(((liveRes.data as unknown as LiveSession[] | null) ?? []).filter(s => s.status === "active" || s.status === "question_results"));
      if (healthRes.overview) {
        setHealth({
          stuckLobby: healthRes.overview.stuckLobbySessions,
          frozenActive: healthRes.overview.frozenActiveSessions,
        });
      } else if (healthRes.error) {
        logActionError(healthRes.error, "admin_health_overview");
      }
      if (killRes.state) setKillSwitchOn(killRes.state.enabled);
      setUpdatedAt(Date.now());
    } catch (err) {
      logActionError(err, "admin overview load");
      setError("Overview failed to load.");
    }
  }, []);

  // Between full loads, only the cheap live figures are polled; the exact
  // table counts and the 14-day series are not worth re-running every 30s.
  const pollLive = useCallback(async () => {
    const [statsRes, liveRes] = await Promise.all([
      supabase.rpc("admin_platform_stats"),
      supabase.rpc("admin_live_sessions" as never),
    ]);
    if (!statsRes.error) {
      setStats(((statsRes.data as unknown as PlatformStats[] | null) ?? [])[0] ?? null);
    }
    if (!liveRes.error) setLive(((liveRes.data as unknown as LiveSession[] | null) ?? []).filter(s => s.status === "active" || s.status === "question_results"));
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
    const t = setInterval(() => void pollLive(), 30_000);
    return () => clearInterval(t);
  }, [load, pollLive]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Last 7 days vs the 7 days before, from the 14-day series.
  const week = useMemo(() => {
    if (series.length < 14) return null;
    const cur = series.slice(-7);
    const prev = series.slice(-14, -7);
    const sum = (rows: DailyStat[], k: keyof DailyStat) =>
      rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
    const pair = (k: keyof DailyStat) => {
      const c = sum(cur, k);
      return { value: c, delta: pctChange(c, sum(prev, k)) };
    };
    return {
      sessions: pair("sessions"),
      participants: pair("participants"),
      answers: pair("answers"),
      newPlayers: pair("new_players"),
    };
  }, [series]);

  const playersConnected = live.reduce((a, s) => a + Number(s.participants ?? 0), 0);

  return (
    <div className="space-y-6">
      <Toolbar>
        <p className="font-mono text-[10px] uppercase text-foreground/45">
          Weekly figures compare the last 7 days with the 7 days before
        </p>
        <RefreshButton onClick={() => void refresh()} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

      <AttentionPanel loading={loading} stats={stats} health={health} killSwitchOn={killSwitchOn} />

      <StatGrid>
        <StatCard
          label="Live now"
          value={formatNumber(stats?.live_sessions)}
          hint={`${plural(playersConnected, "player")} connected`}
          accent="cyan-jolt"
          icon={Radio}
          loading={loading}
        />
        <StatCard
          label="Games · 7d"
          value={formatNumber(week?.sessions.value)}
          delta={week?.sessions.delta}
          hint={`${formatNumber(totals.sessions)} all time`}
          loading={loading}
        />
        <StatCard
          label="Players joined · 7d"
          value={formatNumber(week?.participants.value)}
          delta={week?.participants.delta}
          accent="cyan-jolt"
          loading={loading}
        />
        <StatCard
          label="Answers · 7d"
          value={formatNumber(week?.answers.value)}
          delta={week?.answers.delta}
          hint={`${formatNumber(totals.answers)} all time`}
          accent="amber-spark"
          loading={loading}
        />
        <StatCard
          label="New players · 7d"
          value={formatNumber(week?.newPlayers.value)}
          delta={week?.newPlayers.delta}
          hint={`${formatNumber(stats?.total_players)} registered`}
          accent="pink-shock"
          loading={loading}
        />
        <StatCard
          label="Active hosts"
          value={formatNumber(stats?.active_host_authorizations)}
          hint={`${formatNumber(stats?.total_quizzes)} quizzes`}
          loading={loading}
        />
      </StatGrid>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          eyebrow="Last 14 days"
          title="Activity"
          actions={<SectionLink to="analytics" label="Analytics" />}
        >
          {loading ? (
            <TableSkeleton rows={5} />
          ) : series.length === 0 ? (
            <EmptyState message="No activity recorded yet" />
          ) : (
            <ChartFrame config={activityConfig} height={260}>
              <ComposedChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  {...xAxisProps}
                  tickFormatter={(v) => formatDay(String(v))}
                  minTickGap={20}
                />
                <YAxis {...yAxisProps} />
                {adminTooltip(activityConfig, { labelFormatter: (l) => formatDay(String(l)) })}
                {adminLegend()}
                <Bar
                  dataKey="sessions"
                  fill="var(--color-sessions)"
                  fillOpacity={0.85}
                  radius={[2, 2, 0, 0]}
                  maxBarSize={28}
                />
                <Line
                  dataKey="participants"
                  type="monotone"
                  stroke="var(--color-participants)"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ChartFrame>
          )}
        </Panel>

        <LivePreview loading={loading} live={live} />
      </div>
    </div>
  );
}

function SectionLink({ to, label }: { to: SectionKey; label: string }) {
  return (
    <Link
      to="/admin"
      search={sectionSearch(to)}
      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-foreground/50 hover:text-volt"
    >
      {label} <ArrowRight className="size-3" />
    </Link>
  );
}

type AttentionItem = {
  key: string;
  label: string;
  detail: string;
  accent: Accent;
  icon: React.ComponentType<{ className?: string }>;
  to: SectionKey;
  action: string;
};

function AttentionPanel({
  loading,
  stats,
  health,
  killSwitchOn,
}: {
  loading: boolean;
  stats: PlatformStats | null;
  health: HealthCounts | null;
  killSwitchOn: boolean;
}) {
  const items: AttentionItem[] = [];
  if (killSwitchOn) {
    items.push({
      key: "kill",
      label: "AI generation is blocked",
      detail: "The kill switch is on. Hosts cannot generate questions.",
      accent: "pink-shock",
      icon: Brain,
      to: "ai",
      action: "AI controls",
    });
  }
  if ((stats?.pending_host_requests ?? 0) > 0) {
    items.push({
      key: "requests",
      label: plural(stats!.pending_host_requests, "pending host request"),
      detail: "People waiting for approval to host games.",
      accent: "amber-spark",
      icon: UserPlus,
      to: "users",
      action: "Review",
    });
  }
  if ((stats?.expiring_authorizations ?? 0) > 0) {
    items.push({
      key: "expiring",
      label: plural(stats!.expiring_authorizations, "authorization") + " expiring soon",
      detail: "Time-based hosting access ending within 14 days.",
      accent: "amber-spark",
      icon: Clock,
      to: "users",
      action: "Users",
    });
  }
  if ((health?.stuckLobby ?? 0) > 0) {
    items.push({
      key: "stuck",
      label: plural(health!.stuckLobby, "game") + " stuck in lobby",
      detail: "Players waiting over 15 minutes for the host to start.",
      accent: "pink-shock",
      icon: Hourglass,
      to: "health",
      action: "Health",
    });
  }
  if ((health?.frozenActive ?? 0) > 0) {
    items.push({
      key: "frozen",
      label: plural(health!.frozenActive, "game") + " frozen on a question",
      detail: "No progress for over 10 minutes.",
      accent: "pink-shock",
      icon: Snowflake,
      to: "health",
      action: "Health",
    });
  }

  if (loading) return null;

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-3 border border-volt/30 bg-volt/5 px-4 py-3">
        <CheckCircle2 className="size-4 shrink-0 text-volt" />
        <p className="font-mono text-xs uppercase text-foreground/70">
          Nothing needs attention right now
        </p>
      </div>
    );
  }

  return (
    <Panel
      eyebrow="Needs attention"
      title={plural(items.length, "item")}
      flush
      className="border-amber-spark/40"
    >
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  item.accent === "pink-shock" ? "text-pink-shock" : "text-amber-spark",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs uppercase text-foreground">{item.label}</p>
                <p className="text-xs text-foreground/50">{item.detail}</p>
              </div>
              <Link
                to="/admin"
                search={sectionSearch(item.to)}
                className="inline-flex items-center gap-1 border border-border px-3 py-1.5 font-mono text-[10px] uppercase text-foreground/80 hover:border-volt hover:text-volt"
              >
                {item.action} <ArrowRight className="size-3" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function LivePreview({ loading, live }: { loading: boolean; live: LiveSession[] }) {
  const now = useNow(10_000);
  const shown = live.slice(0, 6);
  return (
    <Panel
      eyebrow="Running now"
      title={loading ? "Live games" : plural(live.length, "live game")}
      actions={<SectionLink to="live" label="All" />}
      flush
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : shown.length === 0 ? (
        <EmptyState message="No games running" icon={Radio} />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-16 shrink-0 font-mono text-xs text-volt">{s.code}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{s.title}</p>
                <p className="font-mono text-[10px] uppercase text-foreground/45">
                  {plural(Number(s.participants ?? 0), "player")} · {timeAgo(s.created_at, now)}
                </p>
              </div>
              <SessionStatusPill status={s.status} />
            </li>
          ))}
          {live.length > shown.length && (
            <li className="px-4 py-2 font-mono text-[10px] uppercase text-foreground/45">
              {live.length - shown.length} more in Live Sessions
            </li>
          )}
        </ul>
      )}
    </Panel>
  );
}
