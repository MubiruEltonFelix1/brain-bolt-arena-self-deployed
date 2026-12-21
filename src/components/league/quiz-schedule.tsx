import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { toastError } from "@/lib/errors";
import { ConfirmAction } from "@/components/league/confirm-action";

export type LeagueQuiz = {
  id: string;
  quiz_id: string;
  position: number;
  quiz: { id: string; title: string; archived_at?: string | null } | null;
};

type Quiz = { id: string; title: string };

/** The ordered list of quizzes the league plays through. Sets the next matchday's default quiz. */
export function QuizSchedule({
  leagueId,
  items,
  myQuizzes,
  onChanged,
}: {
  leagueId: string;
  items: readonly LeagueQuiz[];
  myQuizzes: readonly Quiz[];
  onChanged: () => void;
}) {
  const [addQuizId, setAddQuizId] = useState("");
  const attached = new Set(items.map((q) => q.quiz_id));
  const available = myQuizzes.filter((q) => !attached.has(q.id));

  async function add() {
    if (!addQuizId) return;
    const nextPos = (items.at(-1)?.position ?? -1) + 1;
    const { error } = await supabase
      .from("league_quizzes")
      .insert({ league_id: leagueId, quiz_id: addQuizId, position: nextPos } as never);
    if (error) return toastError(error, { context: "add quiz to league" });
    setAddQuizId("");
    toast.success("Added to the schedule");
    onChanged();
  }

  async function remove(lqId: string) {
    const { error } = await supabase.from("league_quizzes").delete().eq("id", lqId);
    if (error) return toastError(error, { context: "remove quiz from league" });
    onChanged();
  }

  async function move(index: number, dir: -1 | 1) {
    const a = items[index];
    const b = items[index + dir];
    if (!a || !b) return;
    const { error: e1 } = await supabase
      .from("league_quizzes")
      .update({ position: b.position } as never)
      .eq("id", a.id);
    const { error: e2 } = await supabase
      .from("league_quizzes")
      .update({ position: a.position } as never)
      .eq("id", b.id);
    if (e1 || e2) return toastError(e1 || e2, { context: "reorder league quizzes" });
    onChanged();
  }

  const small =
    "min-h-10 min-w-10 border border-border px-2 font-mono text-xs hover:border-volt disabled:opacity-30";

  return (
    <section aria-labelledby="schedule-heading" className="space-y-3">
      <div>
        <h2 id="schedule-heading" className="font-display text-2xl italic uppercase">
          Quiz schedule <span className="text-foreground/40">· {items.length}</span>
        </h2>
        <p className="text-sm text-foreground/60">
          Matchdays play through this list in order. You can still pick any quiz when you start one.
        </p>
      </div>

      {available.length > 0 && (
        <div className="bg-card border border-border p-3 flex flex-col sm:flex-row gap-2">
          <label className="sr-only" htmlFor="schedule-add">
            Quiz to add
          </label>
          <select
            id="schedule-add"
            value={addQuizId}
            onChange={(e) => setAddQuizId(e.target.value)}
            className="flex-1 min-h-11 bg-background border border-border px-3 font-mono text-xs uppercase focus:outline-none focus:border-volt"
          >
            <option value="">Add a quiz…</option>
            {available.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void add()}
            disabled={!addQuizId}
            className="min-h-11 bg-volt text-background font-mono text-xs uppercase px-5 disabled:opacity-40"
          >
            Add
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="border-2 border-dashed border-border p-8 text-center text-sm text-foreground/50">
          No quizzes in the schedule yet.
        </div>
      ) : (
        <ol className="bg-card border border-border divide-y divide-border">
          {items.map((lq, i) => (
            <li key={lq.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="font-display text-xl italic w-8 text-volt">
                {String(i + 1).padStart(2, "0")}
              </span>
              <Link
                to="/quizzes/$id"
                params={{ id: lq.quiz_id }}
                className="flex-1 min-w-0 truncate font-bold hover:text-volt"
              >
                {lq.quiz?.title ?? "Quiz unavailable"}
                {lq.quiz?.archived_at && (
                  <span className="ml-2 font-mono text-[9px] uppercase text-foreground/50">
                    deleted
                  </span>
                )}
              </Link>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => void move(i, -1)}
                  disabled={i === 0}
                  className={small}
                  aria-label={`Move ${lq.quiz?.title ?? "quiz"} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => void move(i, 1)}
                  disabled={i === items.length - 1}
                  className={small}
                  aria-label={`Move ${lq.quiz?.title ?? "quiz"} down`}
                >
                  ↓
                </button>
                <ConfirmAction
                  title="Remove from the schedule?"
                  body="The quiz itself isn't deleted, and past matchdays keep their results."
                  confirmLabel="Remove"
                  onConfirm={() => void remove(lq.id)}
                  className={`${small} hover:border-pink-shock hover:text-pink-shock`}
                >
                  <span aria-hidden="true">✕</span>
                  <span className="sr-only">Remove {lq.quiz?.title ?? "quiz"}</span>
                </ConfirmAction>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
