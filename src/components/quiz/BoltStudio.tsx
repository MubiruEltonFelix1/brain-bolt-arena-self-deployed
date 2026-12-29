import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  LoaderCircle,
  LockKeyhole,
  Undo2,
  Zap,
  Sparkles,
  Timer,
  Trophy,
  X,
  AlignLeft,
  ListChecks,
  Feather,
  History,
  Info,
  ChevronDown,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { proposeSlideEdit } from "@/lib/api/studio.functions";
import { rowPatch, studioInput, type Slide, type StudioInput } from "@/lib/ai/studio";
import { getQuestionType } from "@/lib/question-registry";

type Props = {
  quizId: string;
  index: number;
  source: Slide;
  draft?: boolean;
  disabled?: boolean;
  apply: (from: Slide, to: Slide) => Promise<boolean>;
};
const pill =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[.035] min-h-10 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-volt disabled:opacity-40";
const accents = ["#64d9ff", "#bc9dff", "#ffaf77", "#ff83af", "#7de7cf", "#f8db70"];
const shortcuts = [
  {
    label: "Shorten",
    icon: AlignLeft,
    prompt: "Shorten the question without changing its meaning.",
  },
  { label: "Simplify", icon: Feather, prompt: "Use clear everyday language." },
  {
    label: "Better choices",
    icon: ListChecks,
    prompt: "Make the wrong choices more plausible but unambiguously incorrect.",
  },
  { label: "30 sec", icon: Timer, prompt: "Set the timer to 30 seconds." },
];
const same = (a: Slide, b: Slide) => JSON.stringify(a) === JSON.stringify(b);
function Preview({ value, base }: { value: Slide; base: Slide }) {
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_-30%,#363063,transparent_70%),linear-gradient(130deg,#162137,#101623)] shadow-xl p-4 md:p-7 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-200">
        <span
          className={
            "flex items-center gap-1.5 " + (value.seconds !== base.seconds ? "text-volt" : "")
          }
        >
          <Timer size={15} />
          {value.seconds === null ? "Quiz timer" : value.seconds + " seconds"}
        </span>
        {value.type !== "feedback" && (
          <span
            className={
              "flex items-center gap-1.5 " + (value.points !== base.points ? "text-volt" : "")
            }
          >
            <Trophy size={14} />
            {value.points} pts
          </span>
        )}
        <span className="ml-auto text-slate-300">{getQuestionType(value.type).label}</span>
      </div>
      <h3 className="my-6 md:my-10 text-balance text-center text-xl md:text-[clamp(1.4rem,2.2vw,2rem)] font-extrabold leading-tight tracking-tight whitespace-pre-wrap">
        {value.text || "Untitled question"}
      </h3>
      {value.options.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 md:gap-3">
          {value.options.map((option, i) => {
            const correct = i === value.correct;
            const color = correct ? "#cbff18" : accents[i % accents.length];
            return (
              <div
                key={i}
                style={{
                  backgroundColor: color + "12",
                  borderColor: color + (correct ? "aa" : "38"),
                }}
                className="min-w-0 flex items-center gap-2 md:gap-3 border rounded-xl p-2 md:p-3 min-h-14 md:min-h-[4.5rem]"
              >
                <span
                  style={{ backgroundColor: color + "26", color }}
                  className="grid place-items-center size-6 md:size-8 shrink-0 rounded-lg text-xs font-bold"
                >
                  {"ABCDEF"[i]}
                </span>
                <span
                  className={
                    "min-w-0 font-semibold text-sm md:text-base " +
                    (value.options[i] !== base.options[i] ? "text-volt" : "")
                  }
                >
                  {option || "—"}
                </span>
                {correct && (
                  <Check
                    size={17}
                    aria-label="Correct answer"
                    className="ml-auto shrink-0 text-volt"
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        value.key && (
          <div className="rounded-xl bg-black/25 p-4 text-center font-semibold text-volt">
            <span className="block mb-1 text-xs text-slate-400">Answer key</span>
            {value.key}
          </div>
        )
      )}
    </div>
  );
}
export function BoltStudio({ quizId, index, source, draft, disabled, apply }: Props) {
  const [open, setOpen] = useState(false);
  const [base, setBase] = useState(source);
  const [preview, setPreview] = useState(source);
  const [undo, setUndo] = useState<Slide>();
  const [history, setHistory] = useState<StudioInput["history"]>([]);
  const [message, write] = useState("");
  const [busy, setBusy] = useState<"ask" | "save" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [original, showOriginal] = useState(false);
  const lock = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const dirty = !same(base, preview);
  const stale = !same(base, source);
  const changes = Object.keys(rowPatch(base, preview)).length;
  function start() {
    setBase(source);
    setPreview(source);
    setHistory([]);
    setUndo(undefined);
    setError("");
    setNotice("");
    write("");
    showOriginal(false);
  }
  const [expanded, expand] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const log = scroll.current;
    if (log) log.scrollTop = log.scrollHeight;
    if (stage.current && !busy) stage.current.scrollTop = 0;
  }, [open, history, busy, error, notice, expanded]);
  async function ask() {
    if (lock.current || stale || disabled || !message.trim()) return;
    const parsed = studioInput.safeParse({ quizId, current: preview, history, request: message });
    if (!parsed.success) {
      setError("Check the slide length, choices, points and timer before editing.");
      return;
    }
    lock.current = true;
    setBusy("ask");
    setNotice("");
    setError("");
    try {
      const response = await proposeSlideEdit({ data: parsed.data });
      if ("error" in response) {
        setError(response.error);
        return;
      }
      setHistory((prev) => [...prev, { request: message.trim(), reply: response.reply }].slice(-4));
      expand(false);
      setPreview(response.next);
      showOriginal(false);
      write("");
    } catch {
      setError("Bolt couldn’t respond. Your slide is unchanged.");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  async function commit(target: Slide, reverting = false) {
    if (stale || lock.current || disabled) return;
    lock.current = true;
    setBusy("save");
    setError("");
    setNotice("");
    try {
      if (!(await apply(base, target))) {
        setError("Couldn’t confirm this save. Reload the quiz to check for other changes.");
        return;
      }
      setUndo(reverting ? undefined : base);
      setBase(target);
      setPreview(target);
      showOriginal(false);
      setHistory([]);
      write("");
      setNotice(
        reverting
          ? "Previous version restored."
          : draft
            ? "Draft updated. It hasn’t been added to the quiz yet."
            : "Slide saved.",
      );
    } catch {
      setError("Couldn’t confirm this save. Reload the quiz before trying again.");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  const value = original ? base : preview;
  const changedLabels = [
    base.text !== preview.text && "Question",
    !sameOptions(base, preview) && "Choices",
    base.seconds !== preview.seconds && "Timer",
    base.points !== preview.points && "Points",
  ].filter(Boolean);
  const inactive = !!busy || stale || !!disabled;
  const latest = history.at(-1);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (busy === "save") return;
        if (next && !busy && stale) start();
        if (!next) expand(false);
        setOpen(next);
      }}
    >
      <Dialog.Trigger
        type="button"
        disabled={disabled}
        className="inline-flex items-center gap-2 rounded-full border border-violet-300/30 bg-gradient-to-r from-violet-500/20 to-sky-400/10 px-3.5 py-2 text-sm font-bold text-violet-100 hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-volt disabled:opacity-40"
      >
        <Sparkles size={16} className="text-violet-300" />
        Bolt AI Studio{dirty && !stale && <span className="text-volt text-xs">Preview</span>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            stage.current?.focus();
          }}
          className="fixed z-[91] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col w-full h-dvh md:w-[95vw] md:max-w-[1160px] md:h-[min(90dvh,760px)] overflow-hidden md:rounded-3xl md:border border-white/10 shadow-2xl bg-[#0d121e] text-white text-sm text-left"
        >
          <header className="shrink-0 flex items-center gap-3 py-3 px-4 md:px-6 md:py-4 border-b border-white/10">
            <div className="bg-volt text-black rounded-xl size-9 grid place-items-center">
              <Zap size={21} fill="currentColor" />
            </div>
            <Dialog.Title className="font-display uppercase italic text-xl md:text-2xl">
              Bolt AI <span className="text-volt">Studio</span>
            </Dialog.Title>
            <Dialog.Description className="border-l border-white/15 pl-3 text-xs text-slate-300">
              {draft ? "Draft" : "Slide"} {String(index + 1).padStart(2, "0")}
            </Dialog.Description>
            <Dialog.Close
              aria-label="Close Studio"
              className="ml-auto size-9 grid place-items-center rounded-full bg-white/5 hover:bg-white/10"
            >
              <X size={18} />
            </Dialog.Close>
          </header>
          <div className="flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)_auto] md:grid-rows-1 md:grid-cols-[minmax(0,1fr)_minmax(315px,33%)]">
            <section className="flex min-h-0 min-w-0 flex-col bg-[#090e18]">
              <div className="flex gap-2 items-center justify-between px-4 md:px-6 pt-3 md:pt-5">
                {dirty ? (
                  <div className="inline-flex rounded-xl bg-white/5 p-1">
                    {["Original", "Preview"].map((title, i) => (
                      <button
                        type="button"
                        key={title}
                        aria-pressed={original === (i === 0)}
                        className="px-3 min-h-8 rounded-lg text-xs font-bold text-slate-400 aria-pressed:bg-[#30394b] aria-pressed:text-white"
                        onClick={() => showOriginal(i === 0)}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-slate-300 font-semibold">
                    {draft ? "Draft preview" : "Current slide"}
                  </span>
                )}
                {dirty ? (
                  <span className="text-xs text-slate-300 text-right">
                    {changes} {changes === 1 ? "edit" : "edits"}
                    <span className="hidden lg:inline"> · {changedLabels.join(" + ")}</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs text-slate-400">
                    <LockKeyhole size={13} />
                    Answer locked
                  </span>
                )}
              </div>
              <div
                ref={stage}
                tabIndex={-1}
                className="flex flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 md:p-6 outline-none"
                style={{
                  backgroundImage: "radial-gradient(#ffffff10 1px,transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                <div className="w-full min-w-0 my-auto">
                  <Preview value={value} base={base} />
                </div>
              </div>
              {stale ? (
                <div role="alert" className="p-3 text-amber-200">
                  Slide changed.{" "}
                  <button type="button" className={pill} disabled={!!busy} onClick={start}>
                    Load current slide
                  </button>
                </div>
              ) : dirty ? (
                <div className="flex items-center justify-end px-3 pb-3 md:px-6 md:pb-5 gap-2">
                  <span className="mr-auto hidden lg:flex gap-2 items-center text-xs text-slate-400">
                    <LockKeyhole size={14} />
                    Answer key preserved
                  </span>
                  <button
                    type="button"
                    className={pill + " flex-1 md:flex-none"}
                    disabled={inactive}
                    onClick={() => {
                      setPreview(base);
                      setHistory([]);
                      showOriginal(false);
                      setError("");
                      write("");
                      expand(false);
                    }}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    className="flex-[2] md:flex-none md:px-6 min-h-11 inline-flex gap-2 items-center justify-center rounded-xl bg-volt text-black font-bold disabled:opacity-50"
                    disabled={inactive}
                    onClick={() => (original ? showOriginal(false) : commit(preview))}
                  >
                    {original ? (
                      "Review changes"
                    ) : busy === "save" ? (
                      "Applying…"
                    ) : (
                      <>
                        <Check size={16} />
                        {draft ? "Apply to draft" : "Apply to slide"}
                      </>
                    )}
                  </button>
                </div>
              ) : (
                undo && (
                  <div className="px-4 pb-3">
                    <button
                      type="button"
                      className={pill}
                      disabled={inactive}
                      onClick={() => commit(undo, true)}
                    >
                      <Undo2 size={16} />
                      Undo last edit
                    </button>
                  </div>
                )
              )}
            </section>
            <section
              aria-label="Chat with Bolt"
              className="flex flex-col min-h-0 min-w-0 border-t md:border-t-0 md:border-l border-white/10 bg-[#111825]"
            >
              <div className="hidden md:flex items-center gap-2 p-5 font-semibold">
                <Sparkles size={17} className="text-violet-300" />
                Chat with Bolt
              </div>
              {latest && (
                <button
                  type="button"
                  className="md:hidden flex items-center gap-2 w-full text-left px-4 pt-3 pb-1 text-xs"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  <History size={16} className="text-violet-300 shrink-0" />
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">
                    {expanded ? "Hide conversation" : latest.reply}
                  </span>
                  <ChevronDown size={15} className="ml-auto shrink-0" />
                </button>
              )}
              <div
                ref={scroll}
                className={
                  (expanded ? "block" : "hidden") +
                  " max-h-[22dvh] md:max-h-none md:block md:flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-5 space-y-5 py-3 [overflow-wrap:anywhere]"
                }
              >
                {!history.length && !notice && (
                  <div className="space-y-3 pt-3">
                    <div className="grid place-items-center size-12 rounded-2xl bg-gradient-to-br from-violet-400/35 to-sky-400/10 text-violet-200">
                      <Sparkles size={25} />
                    </div>
                    <h3 className="text-xl font-bold tracking-tight">What would you change?</h3>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Ask for an edit, then refine it here. Your slide stays unchanged until you
                      apply.
                    </p>
                  </div>
                )}
                {history.map((turn, i) => (
                  <div key={i} className="space-y-4">
                    <p className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-[#293353] px-4 py-3 w-fit leading-relaxed">
                      {turn.request}
                    </p>
                    <div className="flex gap-2.5 leading-relaxed">
                      <Sparkles size={17} className="text-violet-300 shrink-0 mt-1" />
                      <p>{turn.reply}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-3 md:px-5 space-y-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-5">
                {busy === "ask" && (
                  <p role="status" className="flex gap-2 text-volt">
                    <LoaderCircle size={17} className="animate-spin" />
                    Preparing preview…
                  </p>
                )}
                {notice && (
                  <p role="status" className="text-volt">
                    {notice}
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-amber-200">
                    {error}
                  </p>
                )}
                <fieldset disabled={inactive} className="space-y-3 min-w-0 disabled:opacity-60">
                  <div className="flex flex-wrap gap-1.5">
                    {shortcuts
                      .filter((s) => s.label !== "Better choices" || preview.options.length)
                      .map(({ label, icon: Icon, prompt }) => (
                        <button
                          type="button"
                          key={label}
                          className={pill + " max-md:px-2 max-md:min-h-9 max-md:text-[11px]"}
                          onClick={() => {
                            write(prompt);
                            input.current?.focus();
                          }}
                        >
                          <Icon size={14} className="hidden md:block text-violet-200" />
                          {label}
                        </button>
                      ))}
                  </div>
                  <div className="flex items-end gap-1 rounded-2xl p-2 bg-[#090f1b] border border-violet-300/30 focus-within:border-violet-300">
                    <textarea
                      ref={input}
                      className="flex-1 min-w-0 bg-transparent text-base md:text-sm resize-none outline-none p-1.5 md:h-20 placeholder:text-slate-400"
                      rows={2}
                      maxLength={500}
                      aria-label="Slide instruction"
                      placeholder={
                        history.length ? "Refine this edit…" : "Ask Bolt to edit this slide…"
                      }
                      value={message}
                      onChange={(e) => write(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void ask();
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={!message.trim()}
                      onClick={ask}
                      aria-label="Send edit request"
                      className="rounded-xl p-3 bg-volt text-black disabled:opacity-40"
                    >
                      <ArrowUp size={18} />
                    </button>
                  </div>
                </fieldset>
                <details className="text-xs text-slate-400">
                  <summary className="flex items-center gap-1.5 cursor-pointer py-1">
                    <Info size={13} />
                    How edits work · 30 requests per hour
                  </summary>
                  <p className="mt-1 max-h-20 overflow-auto leading-relaxed">
                    Bolt uses slide text, answers, settings and the last four exchanges. The answer
                    key, slide type and media stay fixed. Check facts before applying.
                  </p>
                </details>
              </div>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function sameOptions(a: Slide, b: Slide) {
  return JSON.stringify(a.options) === JSON.stringify(b.options);
}
