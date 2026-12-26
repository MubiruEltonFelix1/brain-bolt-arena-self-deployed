import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { logActionError } from "@/lib/errors";
import {
  adminHealthOverview,
  adminHealthStuckLobby,
  adminHealthFrozenActive,
  adminHealthSlowQuestions,
  adminHealthAnswerGaps,
} from "@/lib/api/ai.functions";
import {
  formatDateTime,
  formatDuration,
  formatMs,
  formatNumber,
  formatPercent,
  plural,
} from "./format";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Panel,
  Pill,
  RefreshButton,
  StatCard,
  TableSkeleton,
  Toolbar,
  type Accent,
} from "./ui";

/** Detection thresholds sent to the health RPCs (shown in the UI). */
const THRESHOLDS = {
  stuckLobbyMinutes: 15,
  frozenMinutes: 10,
  slowMs: 60_000,
  gapSeconds: 300,
  lookbackDays: 7,
} as const;

type HealthOverview = {
  totalSessions7d: number;
  stuckLobbySessions: number;
  frozenActiveSessions: number;
  avgResponseMs7d: number | null;
  slowQuestionSessions: number;
  completionRate7d: number | null;
};

type StuckLobbyRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  host_id: string;
  participant_count: number;
  minutes_stuck: number;
  created_at: string;
};

type FrozenActiveRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  current_question_index: number;
  current_question_started_at: string | null;
  participant_count: number;
  minutes_on_question: number;
};

type SlowQuestionRow = {
  question_id: string;
  question_text: string;
  session_code: string;
  current_question_index: number;
  answer_count: number;
  avg_response_ms: number;
  max_response_ms: number;
  pct_slow_answers: number;
};

type AnswerGapRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  question_id: string;
  gap_seconds: number;
  participant_count: number;
  latest_answer_at: string;
};

export function HealthSection() {
  const [overview, setOverview] = useState<HealthOverview | null>(null);
  const [stuckLobby, setStuckLobby] = useState<StuckLobbyRow[]>([]);
  const [frozenActive, setFrozenActive] = useState<FrozenActiveRow[]>([]);
  const [slowQuestions, setSlowQuestions] = useState<SlowQuestionRow[]>([]);
  const [answerGaps, setAnswerGaps] = useState<AnswerGapRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [overviewRes, stuckRes, frozenRes, slowRes, gapRes] = await Promise.all([
        adminHealthOverview({}),
        adminHealthStuckLobby({ data: { minutesStuck: THRESHOLDS.stuckLobbyMinutes } }),
        adminHealthFrozenActive({ data: { minutesStuck: THRESHOLDS.frozenMinutes } }),
        adminHealthSlowQuestions({
          data: { days: THRESHOLDS.lookbackDays, msThreshold: THRESHOLDS.slowMs },
        }),
        adminHealthAnswerGaps({
          data: { days: THRESHOLDS.lookbackDays, gapSeconds: THRESHOLDS.gapSeconds },
        }),
      ]);

      const failed: string[] = [];
      if (overviewRes.error || !overviewRes.overview) {
        setOverview(null);
        failed.push("overview");
      } else setOverview(overviewRes.overview);
      if (stuckRes.error) failed.push("stuck lobbies");
      else setStuckLobby((stuckRes.rows ?? []) as StuckLobbyRow[]);
      if (frozenRes.error) failed.push("frozen games");
      else setFrozenActive((frozenRes.rows ?? []) as FrozenActiveRow[]);
      if (slowRes.error) failed.push("slow questions");
      else setSlowQuestions((slowRes.rows ?? []) as SlowQuestionRow[]);
      if (gapRes.error) failed.push("answer gaps");
      else setAnswerGaps((gapRes.rows ?? []) as AnswerGapRow[]);

      if (failed.length) {
        logActionError(failed, "admin health partial failure");
        setError(`Could not load: ${failed.join(", ")}.`);
      }
      setUpdatedAt(Date.now());
    } catch (err) {
      logActionError(err, "admin_health_load");
      setError("Health diagnostics failed to load.");
    }
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const issueCount =
    stuckLobby.length + frozenActive.length + slowQuestions.length + answerGaps.length;
  const urgent = stuckLobby.length + frozenActive.length;

  const completionAccent: Accent =
    overview?.completionRate7d == null
      ? "muted"
      : overview.completionRate7d >= 90
        ? "volt"
        : overview.completionRate7d >= 70
          ? "amber-spark"
          : "pink-shock";
  const responseAccent: Accent =
    overview?.avgResponseMs7d == null
      ? "muted"
      : overview.avgResponseMs7d <= 5000
        ? "volt"
        : overview.avgResponseMs7d <= 15000
          ? "amber-spark"
          : "pink-shock";

  return (
    <div className="space-y-6">
      <Toolbar>
        <p className="font-mono text-[10px] uppercase text-foreground/45">
          Derived from live tables · past {THRESHOLDS.lookbackDays} days
        </p>
        <RefreshButton onClick={() => void refresh()} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

      {!loading && !refreshing && !error && overview && (
        <div
          className={
            urgent > 0
              ? "flex items-center gap-3 border border-pink-shock/40 bg-pink-shock/10 px-4 py-3"
              : issueCount > 0
                ? "flex items-center gap-3 border border-amber-spark/40 bg-amber-spark/10 px-4 py-3"
                : "flex items-center gap-3 border border-volt/30 bg-volt/5 px-4 py-3"
          }
        >
          {issueCount > 0 ? (
            <AlertTriangle
              className={urgent > 0 ? "size-4 text-pink-shock" : "size-4 text-amber-spark"}
            />
          ) : (
            <CheckCircle2 className="size-4 text-volt" />
          )}
          <p className="font-mono text-xs uppercase text-foreground/80">
            {issueCount === 0
              ? "All checks passing"
              : urgent > 0
                ? `${plural(urgent, "live game")} need attention now`
                : `${plural(issueCount, "issue")} found in recent games`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={`Games · ${THRESHOLDS.lookbackDays}d`}
          value={formatNumber(overview?.totalSessions7d)}
          loading={loading}
        />
        <StatCard
          label="Completion rate"
          value={formatPercent(overview?.completionRate7d, 1)}
          hint="target 90%+"
          accent={completionAccent}
          loading={loading}
        />
        <StatCard
          label="Avg answer time"
          value={formatMs(overview?.avgResponseMs7d)}
          hint="target under 5s"
          accent={responseAccent}
          loading={loading}
        />
        <StatCard
          label="Slow-question games"
          value={formatNumber(overview?.slowQuestionSessions)}
          hint={`answers over ${THRESHOLDS.slowMs / 1000}s`}
          accent={(overview?.slowQuestionSessions ?? 0) > 0 ? "amber-spark" : "volt"}
          loading={loading}
        />
      </div>

      <IssuePanel
        title="Stuck in lobby"
        description={`Players waiting more than ${THRESHOLDS.stuckLobbyMinutes} minutes; the host never started.`}
        count={stuckLobby.length}
        severity="pink-shock"
        loading={loading}
        empty="No games stuck in the lobby."
      >
        <DataTable>
          <thead>
            <tr>
              <th>Code</th>
              <th>Quiz</th>
              <th className="text-right">Players</th>
              <th className="text-right">Waiting</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {stuckLobby.map((r) => (
              <tr key={r.session_id}>
                <td className="text-volt">{r.code}</td>
                <td className="max-w-[280px] truncate font-sans text-sm">{r.quiz_title}</td>
                <td className="text-right tabular-nums">{formatNumber(r.participant_count)}</td>
                <td className="text-right tabular-nums text-pink-shock">{r.minutes_stuck} min</td>
                <td className="whitespace-nowrap text-foreground/60">
                  {formatDateTime(r.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </IssuePanel>

      <IssuePanel
        title="Frozen on a question"
        description={`Active games that have not moved off one question for over ${THRESHOLDS.frozenMinutes} minutes.`}
        count={frozenActive.length}
        severity="pink-shock"
        loading={loading}
        empty="No active games are frozen."
      >
        <DataTable>
          <thead>
            <tr>
              <th>Code</th>
              <th>Quiz</th>
              <th className="text-right">Question</th>
              <th className="text-right">On it for</th>
              <th className="text-right">Players</th>
              <th>Question started</th>
            </tr>
          </thead>
          <tbody>
            {frozenActive.map((r) => (
              <tr key={r.session_id}>
                <td className="text-pink-shock">{r.code}</td>
                <td className="max-w-[280px] truncate font-sans text-sm">{r.quiz_title}</td>
                <td className="text-right tabular-nums">#{r.current_question_index + 1}</td>
                <td className="text-right tabular-nums text-pink-shock">
                  {r.minutes_on_question} min
                </td>
                <td className="text-right tabular-nums">{formatNumber(r.participant_count)}</td>
                <td className="whitespace-nowrap text-foreground/60">
                  {formatDateTime(r.current_question_started_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </IssuePanel>

      <IssuePanel
        title="Slow questions"
        description={`Questions whose answers took over ${THRESHOLDS.slowMs / 1000}s on average in the past ${THRESHOLDS.lookbackDays} days. Often a confusing question or a timer problem.`}
        count={slowQuestions.length}
        severity="amber-spark"
        loading={loading}
        empty="No abnormally slow questions."
      >
        <DataTable>
          <thead>
            <tr>
              <th>Game</th>
              <th>Question</th>
              <th className="text-right">Answers</th>
              <th className="text-right">Avg</th>
              <th className="text-right">Max</th>
              <th className="text-right">Slow answers</th>
            </tr>
          </thead>
          <tbody>
            {slowQuestions.map((r) => (
              <tr key={`${r.session_code}-${r.question_id}`}>
                <td className="text-volt">{r.session_code}</td>
                <td className="max-w-[320px] truncate font-sans text-sm" title={r.question_text}>
                  {r.question_text}
                </td>
                <td className="text-right tabular-nums">{formatNumber(r.answer_count)}</td>
                <td className="text-right tabular-nums">{formatMs(r.avg_response_ms)}</td>
                <td className="text-right tabular-nums text-foreground/60">
                  {formatMs(r.max_response_ms)}
                </td>
                <td className="text-right tabular-nums text-amber-spark">
                  {formatPercent(r.pct_slow_answers)}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </IssuePanel>

      <IssuePanel
        title="Long answer gaps"
        description={`Gaps of more than ${THRESHOLDS.gapSeconds / 60} minutes between answers in the past ${THRESHOLDS.lookbackDays} days. Usually a freeze or a host advancing by hand.`}
        count={answerGaps.length}
        severity="amber-spark"
        loading={loading}
        empty="No unusual answer gaps."
      >
        <DataTable>
          <thead>
            <tr>
              <th>Code</th>
              <th>Quiz</th>
              <th className="text-right">Gap</th>
              <th className="text-right">Players</th>
              <th>Last answer</th>
            </tr>
          </thead>
          <tbody>
            {answerGaps.map((r) => (
              <tr key={`${r.session_id}-${r.question_id}`}>
                <td className="text-volt">{r.code}</td>
                <td className="max-w-[280px] truncate font-sans text-sm">{r.quiz_title}</td>
                <td className="text-right tabular-nums text-amber-spark">
                  {formatDuration(r.gap_seconds)}
                </td>
                <td className="text-right tabular-nums">{formatNumber(r.participant_count)}</td>
                <td className="whitespace-nowrap text-foreground/60">
                  {formatDateTime(r.latest_answer_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </IssuePanel>
    </div>
  );
}

function IssuePanel({
  title,
  description,
  count,
  severity,
  loading,
  empty,
  children,
}: {
  title: string;
  description: string;
  count: number;
  severity: Accent;
  loading: boolean;
  empty: string;
  children: ReactNode;
}) {
  return (
    <Panel
      title={title}
      actions={
        !loading && (
          <Pill accent={count > 0 ? severity : "volt"}>
            {count > 0 ? plural(count, "issue") : "OK"}
          </Pill>
        )
      }
      flush
    >
      <p className="border-b border-border px-4 py-2 text-xs text-foreground/50">{description}</p>
      {loading ? (
        <TableSkeleton rows={3} />
      ) : count === 0 ? (
        <EmptyState message={empty} icon={CheckCircle2} />
      ) : (
        children
      )}
    </Panel>
  );
}
