import { insights } from "@/lib/ai/bolt-profile";
import { ArenaArtwork } from "./ArenaVisuals";
import { BedrockCoach } from "./BedrockCoach";
import { useAuthUser } from "@/hooks/use-auth-user";
import { Link } from "@tanstack/react-router";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import {
  coachPicks,
  explain,
  localModel,
  recallHint,
  type Card,
  type Goal,
} from "@/lib/bolt-coach";
import type { ArenaListItem } from "@/lib/arena";
import type { CompetitionRow } from "@/lib/player-stats";

function Bolt({ children }: { children: ReactNode }) {
  return (
    <section
      aria-label="Bolt companion"
      className="text-left rounded-3xl border border-cyan-300/20 bg-linear-to-br from-[#153544] via-[#0b1a29] to-[#0c1222] p-4 sm:p-6 space-y-4"
    >
      <div className="flex items-center gap-3">
        <img src="/crew/000.webp" alt="" className="size-14 rounded-2xl bg-cyan-300/10" />
        <div>
          <p className="text-volt text-xs font-bold tracking-widest uppercase">Personal coach</p>
          <h2 className="text-2xl font-bold">Bolt AI</h2>
        </div>
      </div>
      {children}
    </section>
  );
}
const action =
  "inline-flex min-h-11 items-center justify-center gap-2 px-4 rounded-xl font-bold bg-volt text-black";
export function BoltCoach({
  items,
  rows,
  played,
  streak,
}: {
  items: ArenaListItem[];
  rows: CompetitionRow[];
  played: string[];
  streak: number;
}) {
  const owner = useAuthUser().user?.id;
  const memory = "bolt-goal:" + (owner ?? "guest");
  const [goal, setGoal] = useState<Goal>(() => {
    try {
      const g = localStorage.getItem(memory);
      if (g === "Explore" || g === "Quick game") return g;
    } catch {
      /* optional */
    }
    return "Practice";
  });
  const [index, setIndex] = useState(0);
  const stats = insights(items, rows);
  const picks = coachPicks(items, rows, played, goal);
  const target = picks.find((p) => p.q.id === stats.review?.quiz);
  const pick = picks[index % picks.length];
  if (!pick) return null;
  return (
    <Bolt>
      {stats.accuracy !== null && (
        <div className="rounded-2xl border border-white/10 bg-black/15 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <div>
              <span className="text-xs font-semibold text-cyan-100">
                Last {stats.count} solo {stats.count === 1 ? "attempt" : "attempts"}
              </span>
              <p className="font-bold text-2xl">
                {stats.accuracy}%{" "}
                <span className="text-sm font-normal text-slate-300">average accuracy</span>
              </p>
            </div>
            {stats.change !== null && (
              <span className="text-sm font-semibold">
                {stats.change > 0 ? "+" : ""}
                {stats.change} percentage points vs previous 5
              </span>
            )}
          </div>
          {[stats.strength, stats.review].map(
            (g) =>
              g && (
                <div key={g.name} className="text-sm">
                  <div className="flex justify-between gap-3 mb-1">
                    <span className="break-words">
                      {g === stats.strength ? "Strong" : "Review"} · {g.name} · {g.count} quizzes
                    </span>
                    <b>{g.score}%</b>
                  </div>
                  <div className="rounded-full h-1.5 overflow-hidden bg-white/10">
                    <div
                      className={g === stats.strength ? "bg-volt h-full" : "bg-cyan-300 h-full"}
                      style={{ width: g.score + "%" }}
                    />
                  </div>
                </div>
              ),
          )}
          <p className="text-xs text-slate-300">
            {stats.review || stats.strength
              ? "Topic scores use your latest attempt per quiz across up to 20 distinct quizzes."
              : "Play two different quizzes in one category to unlock topic insights."}
          </p>
          {target && stats.review && (
            <Link
              className="inline-flex items-center gap-2 text-sm font-bold text-volt min-h-10"
              to="/arena/$quizId"
              params={{ quizId: target.q.id }}
            >
              Practise {stats.review.name} · {target.q.title} <ArrowRight size={15} />
            </Link>
          )}
        </div>
      )}
      <div role="group" aria-label="Coaching goal" className="flex gap-2 flex-wrap">
        {(["Practice", "Explore", "Quick game"] as const).map((g) => (
          <button
            key={g}
            onClick={() => {
              setGoal(g);
              try {
                localStorage.setItem(memory, g);
              } catch {
                /* optional */
              }
              setIndex(0);
            }}
            aria-pressed={goal === g}
            className="text-sm font-bold rounded-xl min-h-11 px-3 bg-white/5 aria-pressed:bg-volt aria-pressed:text-black"
          >
            {g}
          </button>
        ))}
      </div>
      <div
        className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)] items-center rounded-2xl bg-black/20 p-3"
        aria-live="polite"
      >
        <ArenaArtwork
          quizId={pick.q.id}
          title={pick.q.title}
          category={pick.q.arena_category}
          className="h-28 rounded-xl overflow-hidden"
        />
        <div>
          <p className="text-xs font-semibold text-cyan-200">
            {pick.q.question_count} questions {streak >= 2 && ` · ${streak} day streak`}
          </p>
          <h3 className="font-bold text-xl mt-1 break-words">{pick.q.title}</h3>
          <p className="text-sm text-white/75 mt-1">{pick.reason}</p>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        <Link to="/arena/$quizId" params={{ quizId: pick.q.id }} className={action}>
          View quiz <ArrowRight size={18} />
        </Link>
        <BedrockCoach
          key={goal + pick.q.id}
          topic={pick.q.title}
          summary={stats.summary + " Current goal is " + goal + ". " + streak + " day streak."}
        />
      </div>
      {picks.length > 1 && (
        <button
          className="flex mx-auto items-center gap-2 font-semibold text-sm text-cyan-100 min-h-11"
          onClick={() => setIndex(index + 1)}
        >
          <RefreshCw size={15} /> Another pick
        </button>
      )}
    </Bolt>
  );
}

export function AskBolt({ card, correct }: { card: Card; correct?: boolean }) {
  const { user } = useAuthUser();
  if (user && !user.is_anonymous && !card.audio && !card.image)
    return (
      <BedrockCoach
        scene={correct === undefined ? "review" : correct ? "correct" : "missed"}
        card={card}
        topic={card.question}
      />
    );
  return <LocalBolt card={card} />;
}
function LocalBolt({ card }: { card: Card }) {
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    let alive = true;
    const model = localModel();
    if (model && !card.image && !card.audio)
      void model
        .availability()
        .then((state) => {
          if (alive) setReady(state === "available");
        })
        .catch(() => {});
    return () => {
      alive = false;
      active.current?.abort();
    };
  }, [card.image, card.audio]);
  async function ask() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      setText(await explain(card, controller.signal));
    } catch {
      setText(
        "Bolt couldn’t generate a tip. Try recalling the answer without looking, then check the quiz key.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  if (!ready) return null;
  return (
    <div className="mt-3 text-sm text-left rounded-xl bg-black/20 px-3">
      {text ? (
        <div role="status" className="py-3 break-words">
          <b className="text-cyan-200">Bolt · On-device AI may make mistakes</b>
          <p>{text}</p>
        </div>
      ) : (
        <button className="min-h-11 font-bold text-volt" disabled={busy} onClick={ask}>
          {busy ? "Thinking…" : "Ask Bolt to explain"}
        </button>
      )}
    </div>
  );
}

export function BoltReview({ cards }: { cards: Card[] }) {
  const [index, next] = useState(-1);
  const [shown, show] = useState(false);
  const card = cards[index];
  const hint = card ? recallHint(card.answer) : null;
  if (!cards.length) return null;
  return (
    <div className="max-w-lg mx-auto">
      <Bolt>
        {index < 0 ? (
          <>
            <p>
              Let’s revisit {cards.length} {cards.length === 1 ? "question" : "questions"} from this
              run. Practice won’t change your score.
            </p>
            <button className={action} onClick={() => next(0)}>
              Review with Bolt
            </button>
          </>
        ) : card ? (
          <div className="space-y-3 break-words" aria-live="polite">
            <p className="text-sm text-cyan-200">
              Recall {index + 1} / {cards.length}
            </p>
            {card.image && <img className="max-h-44 mx-auto" alt="Quiz prompt" src={card.image} />}
            {card.audio && <audio className="w-full" controls src={card.audio} />}
            <p className="font-bold">{card.question}</p>
            {!shown && hint && (
              <details key={index}>
                <summary className="cursor-pointer text-cyan-200 font-bold py-2">
                  Need a hint?
                </summary>
                <p className="font-mono tracking-wider">{hint}</p>
              </details>
            )}
            {shown ? (
              <>
                <p className="text-volt">{card.answer}</p>
                <AskBolt key={index} card={card} />
                <button
                  className={action}
                  onClick={() => {
                    show(false);
                    next(index + 1);
                  }}
                >
                  {index === cards.length - 1 ? "Finish review" : "Next card"}
                </button>
              </>
            ) : (
              <button className={action} onClick={() => show(true)}>
                Reveal answer
              </button>
            )}
          </div>
        ) : (
          <>
            <p>Review complete. Try the quiz again when you’re ready.</p>
            <button className="text-volt font-bold min-h-11" onClick={() => next(0)}>
              Review again
            </button>
          </>
        )}
      </Bolt>
    </div>
  );
}
