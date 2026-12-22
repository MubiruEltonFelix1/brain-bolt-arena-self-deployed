import { useCallback, useEffect, useState } from "react";
import { Gamepad2, Users, Target, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { logActionError } from "@/lib/errors";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Panel,
  RefreshButton,
  Segmented,
  StatCard,
  StatGrid,
  TableSkeleton,
  Toolbar,
} from "@/components/admin/ui";

type Totals = {
  runs: number;
  guest_runs: number;
  signed_in_runs: number;
  signed_in_players: number;
  quizzes_played: number;
  avg_score: number | null;
  avg_accuracy: number | null;
};
type Daily = { day: string; runs: number; guest_runs: number };
type QuizRow = {
  id: string;
  title: string;
  category: string | null;
  runs: number;
  guest_runs: number;
  avg_score: number | null;
  avg_accuracy: number | null;
  last_played: string;
};
type HardQuestion = { question_id: string; quiz_title: string; text: string; attempts: number; correct_rate: number };
type Stats = { totals: Totals; daily: Daily[]; quizzes: QuizRow[]; hard_questions: HardQuestion[] };

const n = (v: number | null | undefined) => (v == null ? "—" : Number(v).toLocaleString());

/** Solo Arena play: volume, guests vs signed-in, per-quiz results, hardest questions. */
export function ArenaStatsSection() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("admin_arena_stats" as never, { p_days: days } as never);
    setBusy(false);
    if (rpcError) {
      logActionError(rpcError, "admin_arena_stats");
      setError("Arena stats failed to load. Run the arena play tracking migration if this is new.");
      return;
    }
    setError(null);
    setStats(data as unknown as Stats);
    setUpdatedAt(Date.now());
  }, [days]);

  useEffect(() => {
    setStats(null);
    void load();
  }, [load]);

  const t = stats?.totals;
  const max = Math.max(1, ...(stats?.daily ?? []).map((d) => d.runs));

  return (
    <div className="space-y-6">
      <Toolbar>
        <Segmented
          ariaLabel="Period"
          value={days}
          onChange={(v) => setDays(v as 7 | 30 | 90)}
          options={[
            { value: 7, label: "7 days" },
            { value: 30, label: "30 days" },
            { value: 90, label: "90 days" },
          ]}
        />
        <RefreshButton onClick={() => void load()} busy={busy} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <StatGrid>
        <StatCard label="Arena runs" value={n(t?.runs)} loading={!stats && !error} icon={Gamepad2} />
        <StatCard label="Guest runs" value={n(t?.guest_runs)} accent="cyan-jolt" loading={!stats && !error}
          hint={t && t.runs > 0 ? `${Math.round((100 * t.guest_runs) / t.runs)}% of runs` : undefined} />
        <StatCard label="Signed-in players" value={n(t?.signed_in_players)} accent="pink-shock" loading={!stats && !error} icon={Users}
          hint={t ? `${n(t.signed_in_runs)} runs` : undefined} />
        <StatCard label="Quizzes played" value={n(t?.quizzes_played)} accent="amber-spark" loading={!stats && !error} icon={Trophy} />
        <StatCard label="Avg score" value={n(t?.avg_score)} loading={!stats && !error} />
        <StatCard label="Avg accuracy" value={t?.avg_accuracy == null ? "—" : `${t.avg_accuracy}%`} accent="cyan-jolt"
          loading={!stats && !error} icon={Target} />
      </StatGrid>

      <Panel eyebrow="Runs per day" title="Activity">
        {!stats ? (
          <TableSkeleton rows={2} />
        ) : stats.daily.length === 0 ? (
          <EmptyState message="No Arena runs yet" hint="Runs appear here as soon as anyone finishes an Arena quiz." />
        ) : (
          <div className="flex h-40 items-end gap-1" role="img" aria-label="Arena runs per day">
            {stats.daily.map((d) => (
              <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.day}: ${d.runs} runs (${d.guest_runs} guests)`}>
                <div className="bg-volt" style={{ height: `${(100 * (d.runs - d.guest_runs)) / max}%` }} />
                <div className="bg-cyan-jolt" style={{ height: `${(100 * d.guest_runs) / max}%` }} />
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 font-mono text-[10px] uppercase text-foreground/50">
          <span className="text-volt">■</span> Signed in · <span className="text-cyan-jolt">■</span> Guests
        </p>
      </Panel>

      <Panel eyebrow="Most played" title="Quizzes" flush>
        {!stats ? (
          <TableSkeleton rows={5} />
        ) : stats.quizzes.length === 0 ? (
          <div className="p-4"><EmptyState message="Nothing played in this period" hint="Try a longer period." /></div>
        ) : (
          <DataTable>
            <thead>
              <tr><th>Quiz</th><th>Category</th><th>Runs</th><th>Guests</th><th>Avg score</th><th>Accuracy</th><th>Last played</th></tr>
            </thead>
            <tbody>
              {stats.quizzes.map((q) => (
                <tr key={q.id}>
                  <td className="font-sans text-sm">{q.title}</td>
                  <td>{q.category ?? "—"}</td>
                  <td className="tabular-nums">{n(q.runs)}</td>
                  <td className="tabular-nums">{n(q.guest_runs)}</td>
                  <td className="tabular-nums">{n(q.avg_score)}</td>
                  <td className={`tabular-nums ${q.avg_accuracy != null && q.avg_accuracy < 30 ? "text-pink-shock" : ""}`}>
                    {q.avg_accuracy == null ? "—" : `${q.avg_accuracy}%`}
                  </td>
                  <td>{new Date(q.last_played).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Panel>

      <Panel eyebrow="Check the answer key" title="Hardest questions" flush>
        {!stats ? (
          <TableSkeleton rows={4} />
        ) : stats.hard_questions.length === 0 ? (
          <div className="p-4">
            <EmptyState message="Not enough answers yet" hint="Questions show here once signed-in players have answered them at least 3 times." />
          </div>
        ) : (
          <DataTable>
            <thead>
              <tr><th>Question</th><th>Quiz</th><th>Attempts</th><th>Correct</th></tr>
            </thead>
            <tbody>
              {stats.hard_questions.map((h) => (
                <tr key={h.question_id}>
                  <td className="font-sans text-sm max-w-md">{h.text}</td>
                  <td>{h.quiz_title}</td>
                  <td className="tabular-nums">{n(h.attempts)}</td>
                  <td className={`tabular-nums ${h.correct_rate < 20 ? "text-pink-shock" : ""}`}>{h.correct_rate}%</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
        <p className="px-4 pb-4 pt-2 font-mono text-[10px] uppercase text-foreground/45">
          Based on signed-in runs. A very low rate often means the marked answer is wrong.
        </p>
      </Panel>
    </div>
  );
}
