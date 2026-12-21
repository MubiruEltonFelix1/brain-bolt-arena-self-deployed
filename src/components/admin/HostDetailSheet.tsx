import { useEffect, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { logActionError } from "@/lib/errors";
import { adminHostDetail, type HostDetail } from "@/lib/api/admin-hosts.functions";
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
  formatDate,
  formatDateTime,
  formatDay,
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
  Pill,
  SessionStatusPill,
  StatCard,
  type Accent,
} from "./ui";

const weeklyConfig = {
  games: { label: "Games", color: "var(--volt)" },
  players: { label: "Players", color: "var(--cyan-jolt)" },
} satisfies ChartConfig;

export type HostSummary = {
  id: string;
  email: string;
  display_name: string | null;
  created_at: string;
};

const AUTH_STATUS_ACCENT: Record<string, Accent> = {
  active: "volt",
  expired: "muted",
  consumed: "muted",
  revoked: "pink-shock",
};

const AUTH_TYPE_LABEL: Record<string, string> = {
  single: "Single game",
  bundle: "Game bundle",
  time: "Time-based",
};

/** Slide-over with one user's hosting activity. Loads when opened. */
export function HostDetailSheet({
  host,
  onOpenChange,
}: {
  host: HostSummary | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [detail, setDetail] = useState<HostDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!host) return;
    let active = true;
    setLoading(true);
    setError(null);
    setDetail(null);
    adminHostDetail({ data: { profileId: host.id } })
      .then((res) => {
        if (!active) return;
        if (!res.ok || !res.detail) {
          logActionError(res.error, "admin host detail");
          setError(
            res.error === "not_authorized" ? "Not authorized." : "Host statistics failed to load.",
          );
          return;
        }
        setDetail(res.detail);
      })
      .catch((err: unknown) => {
        if (!active) return;
        logActionError(err, "admin host detail");
        setError("Host statistics failed to load.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [host, attempt]);

  const name = host?.display_name || host?.email || "User";

  return (
    <Sheet open={host != null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto border-border bg-background p-0 sm:max-w-2xl"
      >
        <SheetHeader className="sticky top-0 z-10 border-b border-border bg-background/95 px-5 py-4 text-left backdrop-blur">
          <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-jolt">
            Host statistics
          </p>
          <SheetTitle className="truncate font-display text-2xl italic uppercase">
            {name}
          </SheetTitle>
          <SheetDescription className="truncate font-mono text-xs text-foreground/50">
            {host?.email} · joined {formatDate(host?.created_at)}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-5">
          {error && <ErrorBanner message={error} onRetry={() => setAttempt((n) => n + 1)} />}

          {loading || (!detail && !error) ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <StatCard key={i} label="—" value="—" loading />
              ))}
            </div>
          ) : detail ? (
            <HostDetailBody detail={detail} />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function HostDetailBody({ detail }: { detail: HostDetail }) {
  const hasGames = detail.totalGames > 0;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          label="Games hosted"
          value={formatNumber(detail.totalGames)}
          hint={`${formatNumber(detail.games30d)} in last 30d`}
        />
        <StatCard
          label="Players reached"
          value={formatNumber(detail.playersReached)}
          hint={
            detail.avgPlayersPerGame != null ? `${detail.avgPlayersPerGame} per game` : undefined
          }
          accent="cyan-jolt"
        />
        <StatCard
          label="Completed"
          value={formatPercent(detail.completionRate, 0)}
          hint={
            detail.liveGames > 0
              ? `${formatNumber(detail.endedGames)} ended · ${detail.liveGames} open`
              : `${formatNumber(detail.endedGames)} ended`
          }
          accent={
            detail.completionRate == null
              ? "muted"
              : detail.completionRate >= 80
                ? "volt"
                : "amber-spark"
          }
        />
        <StatCard
          label="Quizzes created"
          value={formatNumber(detail.quizzesCreated)}
          hint={`${formatNumber(detail.uniqueQuizzes)} used in games`}
          accent="amber-spark"
        />
        <StatCard
          label="AI generations"
          value={formatNumber(detail.ai?.calls)}
          hint={detail.ai ? `${formatUsd(detail.ai.costUsd)} est. cost` : "unavailable"}
          accent="pink-shock"
        />
        <StatCard
          label="Last hosted"
          value={detail.lastHostedAt ? timeAgo(detail.lastHostedAt) : "Never"}
          hint={detail.firstHostedAt ? `first ${formatDate(detail.firstHostedAt)}` : undefined}
          accent="muted"
        />
      </div>

      {detail.truncated && (
        <p className="font-mono text-[10px] uppercase text-amber-spark">
          Over 5,000 games: totals cover the most recent 5,000.
        </p>
      )}

      <section className="border border-border bg-card p-4">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-foreground/50">
          Weekly activity · last 12 weeks
        </p>
        {hasGames ? (
          <ChartFrame config={weeklyConfig} height={180}>
            <ComposedChart data={detail.weekly} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={gridStroke} strokeDasharray="3 3" />
              <XAxis
                dataKey="weekStart"
                {...xAxisProps}
                tickFormatter={(v) => formatDay(String(v))}
                minTickGap={16}
              />
              <YAxis yAxisId="games" {...yAxisProps} width={28} />
              <YAxis yAxisId="players" orientation="right" {...yAxisProps} width={32} />
              {adminTooltip(weeklyConfig, {
                labelFormatter: (l) => `Week of ${formatDay(String(l))}`,
              })}
              {adminLegend()}
              <Bar
                yAxisId="games"
                dataKey="games"
                fill="var(--color-games)"
                fillOpacity={0.85}
                radius={[2, 2, 0, 0]}
                maxBarSize={22}
              />
              <Line
                yAxisId="players"
                dataKey="players"
                type="monotone"
                stroke="var(--color-players)"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ChartFrame>
        ) : (
          <EmptyState message="This user has not hosted a game" />
        )}
      </section>

      {hasGames && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <section className="border border-border bg-card">
            <p className="border-b border-border px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Recent games
            </p>
            <ul className="divide-y divide-border">
              {detail.recentGames.map((g) => (
                <li key={g.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{g.quizTitle}</p>
                    <p
                      className="font-mono text-[10px] uppercase text-foreground/45"
                      title={formatDateTime(g.createdAt)}
                    >
                      {g.code} · {plural(g.players, "player")} · {timeAgo(g.createdAt)}
                    </p>
                  </div>
                  <SessionStatusPill status={g.status} />
                </li>
              ))}
            </ul>
          </section>

          <section className="border border-border bg-card">
            <p className="border-b border-border px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Most-hosted quizzes
            </p>
            <ol className="divide-y divide-border">
              {detail.topQuizzes.map((q, i) => (
                <li key={q.quizId} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-5 shrink-0 font-display text-base italic text-volt">
                    {i + 1}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-sm">{q.title}</p>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-foreground/60">
                    {plural(q.games, "game")}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      <section className="border border-border bg-card">
        <p className="border-b border-border px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-foreground/50">
          Hosting access history
        </p>
        {detail.authorizations.length === 0 ? (
          <EmptyState message="No hosting authorizations" />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Type</th>
                <th>Status</th>
                <th>Details</th>
                <th>Granted</th>
              </tr>
            </thead>
            <tbody>
              {detail.authorizations.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap">
                    {AUTH_TYPE_LABEL[a.authorization_type] ?? humanize(a.authorization_type)}
                  </td>
                  <td>
                    <Pill accent={AUTH_STATUS_ACCENT[a.status] ?? "muted"}>{a.status}</Pill>
                  </td>
                  <td className="whitespace-nowrap text-foreground/60">
                    {a.authorization_type === "time"
                      ? `Until ${formatDate(a.expires_at)}`
                      : `${formatNumber(a.remaining_sessions ?? 0)} games left`}
                  </td>
                  <td className="whitespace-nowrap text-foreground/60">
                    {formatDate(a.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </section>
    </>
  );
}
