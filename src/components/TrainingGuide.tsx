import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Headphones,
  Zap,
  Target,
  ListChecks,
  ToggleRight,
  Image,
  ArrowDownUp,
  MapPin,
  Hash,
  Keyboard,
  MessageSquare,
  Images,
} from "lucide-react";
import { DEMO_QUESTIONS } from "@/lib/demo-questions";
import { getQuestionType, type QuestionTypeId } from "@/lib/question-registry";
import { resolveConfidenceBand } from "@/lib/confidence-scoring";

const icons = {
  mcq: ListChecks,
  true_false: ToggleRight,
  image_reveal: Image,
  audio: Headphones,
  ordering: ArrowDownUp,
  map_pin: MapPin,
  number: Hash,
  type: Keyboard,
  feedback: MessageSquare,
  image_mcq: Images,
} satisfies Record<QuestionTypeId, typeof Image>;
const formats = [...new Set<QuestionTypeId>(DEMO_QUESTIONS.map((q) => q.type))];
const extra = (Object.keys(icons) as QuestionTypeId[]).filter((id) => !formats.includes(id));
const risk = resolveConfidenceBand(0);

function Formats({ ids }: { ids: QuestionTypeId[] }) {
  return (
    <ul className="grid gap-x-6 sm:grid-cols-2">
      {ids.map((id) => {
        const Icon = icons[id];
        const meta = getQuestionType(id);
        return (
          <li key={id} className="flex items-center gap-3 border-t border-white/10 py-3">
            <span
              className="rounded-xl p-2.5"
              style={{
                color: "var(--" + meta.accent + ")",
                background: "color-mix(in srgb, currentColor 10%, transparent)",
              }}
            >
              <Icon size={21} aria-hidden />
            </span>
            <div>
              <h3 className="font-bold">{meta.label}</h3>
              <p className="text-sm text-slate-300">{meta.playerHint}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TrainingGuide({
  start,
  embedded = false,
}: {
  embedded?: boolean;
  start: (confidence: boolean) => void;
}) {
  const [confidence, select] = useState(false);
  return (
    <div className={"mx-auto max-w-5xl pb-10 " + (embedded ? "" : "px-4 sm:px-8")}>
      {!embedded && (
        <nav className="flex justify-between items-center py-4 text-sm font-bold">
          <Link to="/arena" className="flex gap-2 items-center min-h-11 hover:text-volt">
            <ArrowLeft size={18} /> Arena
          </Link>
          <span className="font-display italic text-volt text-xl">BRAINBOLT</span>
        </nav>
      )}
      <section
        className="rounded-3xl bg-cover bg-center text-center px-4 py-10 sm:py-14"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at center,#001324e6 5%,#001324aa 42%,transparent 78%),url(/island.webp)",
        }}
      >
        <p className="text-xs font-bold text-cyan-200 tracking-[.22em] uppercase">Solo practice</p>
        <h1 className="mt-3 font-display italic uppercase text-5xl sm:text-7xl leading-none">
          Training <span className="text-volt">Arena</span>
        </h1>
        <p className="mt-3 font-bold text-sm sm:text-base">
          {DEMO_QUESTIONS.length} questions · {formats.length} formats · No account required
        </p>
      </section>
      <div className="mt-8 grid md:grid-cols-[1fr_20rem] items-start gap-8">
        <section className="md:col-start-2 md:row-start-1 md:sticky md:top-6 rounded-3xl bg-[#0b2033] p-5 border border-white/10">
          <h2 className="font-display text-2xl italic uppercase">Choose a mode</h2>
          {[false, true].map((value) => {
            const Icon = value ? Target : Zap;
            const Mark = value === confidence ? CheckCircle2 : Circle;
            return (
              <button
                type="button"
                key={String(value)}
                aria-pressed={value === confidence}
                onClick={() => select(value)}
                className="mt-3 rounded-2xl p-4 text-left w-full border border-white/15 aria-pressed:border-volt aria-pressed:bg-volt/5 hover:bg-white/5"
              >
                <span className="flex items-center gap-2 font-bold">
                  <Icon size={18} className={value ? "text-cyan-300" : "text-volt"} />
                  {value ? "Confidence Level" : "Standard"}
                  <Mark
                    size={18}
                    className={"ml-auto " + (value === confidence ? "text-volt" : "text-white/40")}
                  />
                </span>
                <span className="block mt-2 text-sm text-slate-300">
                  {value
                    ? "After each answer, keep your score or choose Confident for +" +
                      risk.confidentCorrect +
                      " if right and " +
                      risk.confidentWrong +
                      " if wrong."
                    : "Answer before time runs out. Faster correct answers earn more points."}
                </span>
              </button>
            );
          })}
          <button
            onClick={() => start(confidence)}
            className="flex items-center justify-center gap-3 bg-volt text-black text-lg font-bold rounded-xl mt-5 py-3 w-full hover:brightness-110"
          >
            Start training <ArrowRight size={20} />
          </button>
          <p className="text-xs text-center mt-3 text-slate-300">
            Practice scores stay out of the rankings.
          </p>
        </section>
        <section className="md:row-start-1 md:col-start-1 min-w-0">
          <h2 className="font-display text-2xl italic uppercase">Inside this session</h2>
          <p className="mt-1 mb-4 text-sm text-slate-300">
            Check the answer after each round. Turn on sound for the audio question.
          </p>
          <Formats ids={formats} />
          <details className="mt-3">
            <summary className="cursor-pointer text-cyan-200 py-3 font-bold">
              More formats in other quizzes ({extra.length})
            </summary>
            <Formats ids={extra} />
          </details>
        </section>
      </div>
    </div>
  );
}
