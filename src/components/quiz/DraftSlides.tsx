import { useState, useRef, useEffect, type ReactNode } from "react";
import type { BrainBoltQuestion } from "@/lib/quiz/validate";
import { getQuestionType } from "@/lib/question-registry";
export function DraftSlides({
  locked,
  children,
  ...draft
}: {
  questions: BrainBoltQuestion[];
  excluded: Set<number>;
  locked: boolean;
  children: (q: BrainBoltQuestion, i: number) => ReactNode;
}) {
  const [active, focus] = useState(0);
  const [all, showAll] = useState(false);

  const rail = useRef<HTMLElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const current = Math.min(active, draft.questions.length - 1);
  function jump(i: number) {
    focus(i);
    if (all)
      review.current
        ?.querySelectorAll("[data-draft-slide]")
        [i]?.scrollIntoView({ block: "nearest" });
    const item = rail.current?.children[i] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  useEffect(() => {
    review.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <div ref={review} className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">
          Review slides{" "}
          <span className="text-sm text-white/60">
            · {draft.questions.length} questions · {draft.excluded.size} skipped
          </span>
        </h2>
        <button
          type="button"
          className="min-h-11 font-bold text-volt"
          onClick={() => showAll(!all)}
        >
          {all ? "Focus" : "Show all"}
        </button>
      </div>
      {draft.questions.length === 0 ? (
        <p>No slides left. Discard this draft to generate another set.</p>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[210px_minmax(0,1fr)] items-start">
          <nav
            ref={rail}
            aria-label="Draft slides"
            className="min-w-0 flex lg:flex-col gap-2 overflow-auto lg:max-h-[65vh] lg:sticky lg:top-20 pb-2"
          >
            {draft.questions.map((q, i) => (
              <button
                key={i}
                type="button"
                aria-current={current === i}
                onClick={() => jump(i)}
                className="w-40 lg:w-full shrink-0 rounded-xl bg-card border border-border aria-current:border-volt aria-current:bg-volt/10 text-left p-3 hover:border-white/50"
              >
                <span className="block truncate text-xs font-bold">
                  {i + 1}. {q.text || "Untitled"}
                </span>
                <span className="block truncate text-xs text-white/60 mt-1">
                  {draft.excluded.has(i) ? "Skipped · " : ""}
                  {getQuestionType(q.type).label}
                </span>
                <span className="flex gap-1 mt-2" aria-hidden>
                  {Array.from(
                    {
                      length: "options" in q ? q.options.length : q.type === "true_false" ? 2 : 1,
                    },
                    (_, j) => (
                      <span
                        key={j}
                        className={
                          "h-1 w-4 rounded " +
                          [
                            "bg-rose-400",
                            "bg-blue-400",
                            "bg-amber-300",
                            "bg-teal-400",
                            "bg-violet-400",
                            "bg-orange-400",
                          ][j]
                        }
                      />
                    ),
                  )}
                </span>
              </button>
            ))}
          </nav>
          <div className="min-w-0 space-y-3">
            {!all && (
              <div className="flex justify-between items-center text-sm">
                <button
                  type="button"
                  className="min-h-11 disabled:opacity-40"
                  disabled={current === 0}
                  onClick={() => jump(current - 1)}
                >
                  ← Previous
                </button>
                <strong aria-live="polite">
                  {current + 1} / {draft.questions.length}
                </strong>
                <button
                  type="button"
                  className="min-h-11 disabled:opacity-40"
                  disabled={current === draft.questions.length - 1}
                  onClick={() => jump(current + 1)}
                >
                  Next →
                </button>
              </div>
            )}
            {draft.questions.map((q, i) =>
              !all && i !== current ? null : (
                <fieldset
                  data-draft-slide
                  key={i}
                  disabled={locked}
                  className="min-w-0 scroll-mt-20"
                  onFocus={() => focus(i)}
                >
                  {children(q, i)}{" "}
                </fieldset>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
