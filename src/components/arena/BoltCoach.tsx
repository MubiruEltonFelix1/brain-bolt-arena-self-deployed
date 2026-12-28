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
      className="text-left rounded-3xl border border-cyan-300/20 bg-linear-to-br from-[#103648] via-[#0b2134] to-[#181638] p-4 sm:p-6 space-y-4"
    >
      <div className="flex items-center gap-3">
        <img src="/crew/000.webp" alt="" className="size-16 rounded-full bg-cyan-300/10" />
        <div>
          <p className="text-volt text-xs font-bold tracking-widest uppercase">BrainBolt</p>
          <h2 className="text-2xl font-bold">Bolt • Your coach</h2>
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
  const picks = coachPicks(items, rows, played, goal);
  const pick = picks[index % picks.length];
  if (!pick) return null;
  return (
    <Bolt>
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
            className="text-sm font-bold rounded-full min-h-11 px-3 bg-white/5 aria-pressed:bg-cyan-200 aria-pressed:text-black"
          >
            {g}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <p className="text-sm text-white/80">
          {streak >= 2 && `${streak} days in a row! `}
          {pick.reason}
        </p>
        <h3 className="font-bold text-xl mt-2 break-words">{pick.q.title}</h3>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/arena/$quizId" params={{ quizId: pick.q.id }} className={action}>
          View quiz <ArrowRight size={18} />
        </Link>
        {picks.length > 1 && (
          <button
            className="flex items-center gap-2 font-bold px-3 min-h-11"
            onClick={() => setIndex(index + 1)}
          >
            <RefreshCw size={16} />
            Another pick
          </button>
        )}
      </div>
      <BedrockCoach
        key={goal + pick.q.id}
        topic={pick.q.title}
        summary={goal + " · " + streak + " day streak. " + pick.reason}
      />
    </Bolt>
  );
}

export function AskBolt({ card }: { card: Card }) {
  const { user } = useAuthUser();
  if (user && !user.is_anonymous && !card.audio && !card.image)
    return <BedrockCoach card={card} topic={card.question} />;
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
