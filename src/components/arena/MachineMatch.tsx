import { Link } from "@tanstack/react-router";
import { Bot, ArrowRight, Share2, UserRound } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { primary } from "@/lib/bolt-play";
import data from "@/lib/machine-rounds.json";
import picks from "@/lib/machine-picks.json";

type Round = {
  id: keyof typeof picks;
  title: string;
  questions: [string, string[], number, string][];
};
const rounds = data as Round[];
const shell =
  "rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_top_right,#233776,transparent_65%),linear-gradient(125deg,#142925,#080d19)] p-4 sm:p-8";
const label = "text-xs font-bold tracking-widest uppercase text-volt";
const name = "FLAN-T5 Small";

export function MachineBanner() {
  return (
    <Link
      to="/arena"
      search={{ tab: "ai" }}
      className={shell + " group flex items-center justify-between gap-2"}
    >
      <div>
        <p className={label}>Solo challenge • Free to play</p>
        <h2 className="font-display uppercase italic text-4xl sm:text-6xl my-2">
          Humans <span className="text-volt">vs</span> AI
        </h2>
        <p className="text-white/80">Six questions. Can you beat {name}?</p>
        <span className="inline-flex items-center mt-4 gap-2 font-bold text-volt">
          Choose a round <ArrowRight size={18} />
        </span>
      </div>
      <Bot
        aria-hidden
        className="size-16 sm:size-32 shrink-0 text-cyan-200 sm:mr-10 -rotate-12 group-hover:rotate-0 transition-transform"
        strokeWidth={1.4}
      />
    </Link>
  );
}

export function MachineMatch({ round }: { round?: string }) {
  const pack = rounds.find((r) => r.id === round);
  if (pack) return <Match key={pack.id} pack={pack} />;
  return (
    <section className={shell + " space-y-5"}>
      <Link to="/arena" search={{ tab: "play" }} className={label}>
        ← Play
      </Link>
      <h2 className="font-display text-5xl italic uppercase">
        Humans <span className="text-volt">vs</span> AI
      </h2>
      <p className="max-w-xl text-white/80">
        Face {name} over six questions. Its picks were recorded in advance using the same choices.
        One point per correct answer. No timer or ranking.
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        {rounds.map((r, i) => (
          <Link
            key={r.id}
            to="/arena"
            search={{ tab: "ai", round: r.id }}
            className="rounded-2xl p-5 bg-black/35 hover:bg-black/60 border border-white/15 hover:border-volt"
          >
            <span className={label}>Round 0{i + 1}</span>
            <strong className="flex items-center justify-between text-xl gap-2 mt-3">
              {r.title}
              <ArrowRight className="shrink-0" size={18} />
            </strong>
          </Link>
        ))}
      </div>
    </section>
  );
}

const subscribe = () => () => {};

function Match({ pack }: { pack: Round }) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const machine = picks[pack.id];
  const total = pack.questions.length;
  const score = (choices: number[]) =>
    answers.reduce((n, _, i) => n + Number(choices[i] === pack.questions[i][2]), 0);
  const human = score(answers),
    ai = score(machine);
  const revealed = answers.length > index;
  const finished = index === total;
  const result = human === ai ? "It’s a draw" : human > ai ? "You win" : "AI wins";
  async function share() {
    const text = `BrainBolt • Humans vs AI — ${pack.title}\nI scored ${human}/${total} against ${name} (${ai}/${total}). Can you beat us?`;
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + "\n" + url);
        toast.success("Challenge copied");
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        window.prompt("Copy your challenge", text + "\n" + url);
    }
  }
  const [question, options, correct, why] = pack.questions[index] ?? [];
  return (
    <section className={shell + " max-w-3xl mx-auto space-y-5"}>
      <div className="flex justify-between items-center gap-2">
        <Link to="/arena" search={{ tab: "ai" }} className={label}>
          ← Humans vs AI
        </Link>
        <span className="text-sm text-right">{pack.title}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center rounded-2xl bg-black/40 py-4 text-center">
        <div className="text-volt">
          <UserRound className="mx-auto" />
          You
        </div>
        <strong className="text-4xl tabular-nums">
          <span className="text-volt">{human}</span> – <span className="text-cyan-200">{ai}</span>
        </strong>
        <div className="text-cyan-200 text-xs">
          <Bot className="mx-auto" />
          {name}
        </div>
      </div>
      {finished ? (
        <div className="text-center space-y-5">
          <h2 aria-live="polite" className="font-display italic uppercase text-5xl">
            {result}
          </h2>
          <p>
            You answered {human} of {total} correctly. {name} got {ai}.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <button className={primary} onClick={share}>
              <Share2 size={18} /> Share challenge
            </button>
            <Link className="py-3 font-bold" to="/arena" search={{ tab: "ai" }}>
              Choose another round →
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className={label}>
            Question {index + 1} / {total} · Recorded AI picks
          </p>
          <h2 aria-live="polite" className="text-xl sm:text-2xl font-bold">
            {question}
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {options.map((o, i) => (
              <button
                key={index + "-" + i}
                disabled={!ready || revealed}
                onClick={() => setAnswers([...answers, i])}
                className={
                  "min-h-14 text-left rounded-xl p-3 border font-bold " +
                  (revealed && i === correct
                    ? "border-volt text-volt bg-volt/10"
                    : answers[index] === i
                      ? "border-rose-400 text-rose-200"
                      : "border-white/15 bg-black/30 enabled:hover:border-cyan-300")
                }
              >
                {o}
                {revealed && (
                  <span className="block text-xs">
                    {[
                      i === correct && "Correct",
                      answers[index] === i && "You",
                      machine[index] === i && "AI",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div role="status">
            {revealed && (
              <>
                <p className="font-bold mb-1">
                  {answers[index] === correct ? "Correct!" : "Missed it."} AI chose{" "}
                  {options[machine[index]]}.
                </p>
                <p className="text-white/80">{why}</p>
              </>
            )}
          </div>
          {revealed && (
            <button className={primary + " w-full"} onClick={() => setIndex(index + 1)}>
              {index + 1 === total ? "See results" : "Next question"} <ArrowRight size={18} />
            </button>
          )}
        </>
      )}
    </section>
  );
}
