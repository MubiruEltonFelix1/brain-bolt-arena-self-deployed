import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/league/confirm-action";
import type { LeagueQuiz } from "@/components/league/quiz-schedule";
import {
  cancelLeagueMatchday,
  startLeagueMatchday,
  type GameMode,
  type LeagueMatchday,
} from "@/lib/leagues/api";
import { pickNextMatchdayQuiz } from "@/lib/leagues/matchday";
import { toastLeagueError } from "@/lib/leagues/errors";

type Quiz = { id: string; title: string };

/**
 * Start (or get back to) a league matchday. One open matchday per league:
 * while one is open, this panel only offers to resume or cancel it.
 */
export function MatchdayPanel({
  leagueId,
  schedule,
  quizzes,
  playedQuizIds,
  openMatchday,
  livePin,
  onChanged,
}: {
  leagueId: string;
  schedule: readonly LeagueQuiz[];
  quizzes: readonly Quiz[];
  playedQuizIds: readonly string[];
  openMatchday: LeagueMatchday | null;
  livePin: string | null;
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const [quizId, setQuizId] = useState("");
  const [gameMode, setGameMode] = useState<GameMode>("standard");
  const [busy, setBusy] = useState(false);

  const available = useMemo(() => new Set(quizzes.map((q) => q.id)), [quizzes]);
  const scheduled = useMemo(
    () =>
      [...schedule].sort((a, b) => a.position - b.position).filter((s) => available.has(s.quiz_id)),
    [schedule, available],
  );
  const scheduledIds = new Set(scheduled.map((s) => s.quiz_id));
  const others = quizzes.filter((q) => !scheduledIds.has(q.id));
  const suggested = pickNextMatchdayQuiz(schedule, playedQuizIds, available);

  // Preselect the next quiz in the schedule, and recover if the choice disappears.
  useEffect(() => {
    if (quizId && available.has(quizId)) return;
    setQuizId(suggested ?? quizzes[0]?.id ?? "");
  }, [suggested, quizzes, available, quizId]);

  async function open(selectedQuiz: string, mode: GameMode) {
    setBusy(true);
    try {
      const row = await startLeagueMatchday(leagueId, selectedQuiz, mode);
      toast.success(
        row.created ? `Lobby open · PIN ${row.code}` : `Back to your matchday · PIN ${row.code}`,
      );
      void navigate({ to: "/host/$sessionId", params: { sessionId: row.session_id } });
    } catch (e) {
      toastLeagueError(e, {
        context: "start league matchday",
        onHostAccess: () => void navigate({ to: "/request-hosting" }),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function cancel(competitionId: string) {
    setBusy(true);
    try {
      await cancelLeagueMatchday(competitionId);
      toast.success("Matchday cancelled");
      onChanged();
    } catch (e) {
      toastLeagueError(e, { context: "cancel league matchday" });
    } finally {
      setBusy(false);
    }
  }

  const primary =
    "min-h-12 w-full sm:w-auto bg-volt text-background font-display text-lg uppercase italic px-6 skew-cta active:scale-95 disabled:opacity-50";
  const field =
    "w-full bg-background border border-border px-3 py-2.5 font-mono text-xs uppercase focus:outline-none focus:border-volt";

  if (openMatchday) {
    const live = openMatchday.status === "running";
    return (
      <section
        aria-labelledby="matchday-heading"
        className="border-2 border-pink-shock/60 bg-card p-5 space-y-4"
      >
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-pink-shock">
            ● {live ? "Matchday in progress" : "Lobby open"}
          </p>
          <h2 id="matchday-heading" className="font-display text-2xl italic uppercase">
            Matchday {openMatchday.matchday}
          </h2>
          <p className="text-sm text-foreground/70">
            {openMatchday.quiz_title ?? "Quiz"}
            {livePin && !live && (
              <>
                {" "}
                · Players join with PIN <span className="font-mono text-volt">{livePin}</span> or
                your league code.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void open(openMatchday.quiz_id, "standard")}
            className={primary}
          >
            {busy ? "Opening…" : "Resume matchday"}
          </button>
          {!live && (
            <ConfirmAction
              title="Cancel this matchday?"
              body="It won't count for the league. Players in the lobby will need a new PIN for the next matchday."
              confirmLabel="Cancel matchday"
              danger
              disabled={busy}
              onConfirm={() => void cancel(openMatchday.competition_id)}
              className="min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/60 hover:text-pink-shock"
            >
              Cancel matchday
            </ConfirmAction>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="matchday-heading"
      className="border-2 border-volt bg-card p-5 space-y-4"
    >
      <div>
        <h2 id="matchday-heading" className="font-display text-2xl italic uppercase">
          Run a matchday
        </h2>
        <p className="text-sm text-foreground/70">
          Opens a lobby for this league. Results count as soon as the game ends.
        </p>
      </div>

      {quizzes.length === 0 ? (
        <p className="text-sm text-foreground/70">
          You need a quiz first.{" "}
          <Link to="/create" className="text-volt underline">
            Create a quiz
          </Link>
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quizId) void open(quizId, gameMode);
          }}
          className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-foreground/60">Quiz</span>
              <select value={quizId} onChange={(e) => setQuizId(e.target.value)} className={field}>
                {scheduled.length > 0 && (
                  <optgroup label="League schedule">
                    {scheduled.map((s, i) => (
                      <option key={s.id} value={s.quiz_id}>
                        {String(i + 1).padStart(2, "0")} · {s.quiz?.title ?? "Quiz"}
                        {s.quiz_id === suggested ? " (next)" : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                {others.length > 0 && (
                  <optgroup label={scheduled.length > 0 ? "Other quizzes" : "Your quizzes"}>
                    {others.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-foreground/60">Game mode</span>
              <select
                value={gameMode}
                onChange={(e) => setGameMode(e.target.value as GameMode)}
                className={field}
              >
                <option value="standard">Standard</option>
                <option value="confidence_level">Confidence Level</option>
              </select>
            </label>
          </div>
          <button type="submit" disabled={busy || !quizId} className={primary}>
            {busy ? "Opening…" : "Start matchday"}
          </button>
        </form>
      )}
    </section>
  );
}
