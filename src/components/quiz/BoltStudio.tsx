import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, LoaderCircle, LockKeyhole, Undo2, Zap } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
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
  "rounded-xl border border-white/15 px-3 min-h-10 font-semibold text-xs hover:border-volt disabled:opacity-40";
const same = (a: Slide, b: Slide) => JSON.stringify(a) === JSON.stringify(b);
function Preview({ value, base }: { value: Slide; base: Slide }) {
  const changed = (v: boolean) => (v ? "text-volt" : "text-slate-200");
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3 [overflow-wrap:anywhere]">
      <p className={"font-bold text-lg " + changed(value.text !== base.text)}>
        {value.text || "Untitled question"}
      </p>
      {value.options.map((option, i) => (
        <div
          key={i}
          className={
            "flex items-start gap-3 rounded-xl bg-black/20 px-3 py-2 " +
            changed(option !== base.options[i])
          }
        >
          <span className="text-slate-400">{"ABCDEF"[i]}</span>
          <span>{option}</span>
          {i === value.correct && (
            <Check aria-label="Correct answer" className="ml-auto text-volt shrink-0" size={18} />
          )}
        </div>
      ))}
      {!value.options.length && value.key && <p className="text-cyan-200">Answer · {value.key}</p>}
      <div className="flex gap-4 text-xs">
        <span className={changed(value.seconds !== base.seconds)}>
          {value.seconds === null ? "Quiz timer" : value.seconds + " seconds"}
        </span>
        {value.type !== "feedback" && (
          <span className={changed(value.points !== base.points)}>{value.points} base points</span>
        )}
      </div>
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
  useEffect(() => {
    const body = scroll.current;
    if (!body) return;
    const reply = body.querySelector<HTMLElement>("[data-latest-reply]");
    body.scrollTop =
      busy || notice || error
        ? body.scrollHeight
        : reply
          ? body.scrollTop +
            reply.getBoundingClientRect().top -
            body.getBoundingClientRect().top -
            12
          : 0;
  }, [history, busy, error, notice]);
  async function ask() {
    if (lock.current || stale || !message.trim()) return;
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
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (busy === "save") return;
        if (next && !busy && !same(base, source)) start();
        setOpen(next);
      }}
    >
      <SheetTrigger
        type="button"
        disabled={disabled}
        className="inline-flex items-center gap-2 rounded-xl border border-volt/25 bg-volt/10 px-3 py-2 text-sm font-bold text-volt hover:bg-volt/20 disabled:opacity-40"
      >
        <Zap size={16} fill="currentColor" />
        Bolt AI Studio{dirty && !stale ? " · Preview" : ""}
      </SheetTrigger>
      <SheetContent
        className="flex h-dvh w-full sm:max-w-[520px] flex-col gap-0 bg-[#08121d] border-white/10 text-white text-sm p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          scroll.current?.focus();
        }}
      >
        <header className="bg-gradient-to-br from-[#163846] to-[#0b1726] p-5 pr-10 border-b border-white/10">
          <SheetTitle className="flex items-center gap-2 font-display italic uppercase text-2xl text-white">
            <Zap className="text-volt" fill="currentColor" />
            Bolt AI Studio
          </SheetTitle>
          <SheetDescription className="mt-1 text-cyan-100">
            {draft ? "Draft" : "Slide"} {index + 1} · {getQuestionType(base.type).label}
          </SheetDescription>
        </header>
        <div
          tabIndex={-1}
          ref={scroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 outline-none [overflow-wrap:anywhere]"
        >
          {!history.length && !notice && (
            <p className="text-slate-300">
              Describe your edit, then refine the preview. Check facts before applying.
            </p>
          )}
          {history.map((turn, i) => (
            <div key={i} className="space-y-2">
              <p className="ml-auto w-fit max-w-[90%] bg-cyan-200/10 rounded-2xl rounded-br-sm p-3">
                {turn.request}
              </p>
              <p
                data-latest-reply={i === history.length - 1 ? "" : undefined}
                className="leading-relaxed"
              >
                <strong className="text-volt">Bolt </strong>
                {turn.reply}
              </p>
            </div>
          ))}
          {dirty && (
            <div className="flex gap-2 items-center">
              {["Original", "Preview"].map((title, i) => (
                <button
                  type="button"
                  key={title}
                  aria-pressed={original === (i === 0)}
                  className={pill + " aria-pressed:bg-white/10 aria-pressed:text-volt"}
                  onClick={() => showOriginal(i === 0)}
                >
                  {title}
                </button>
              ))}
              <span className="ml-auto text-xs text-slate-300">
                {changes} {changes === 1 ? "field" : "fields"} changed
              </span>
            </div>
          )}
          <Preview base={base} value={original ? base : preview} />
          <p className="flex gap-2 text-xs text-slate-400">
            <LockKeyhole size={15} className="shrink-0" />
            Answer key, type and media stay fixed. Bolt uses slide text, answers, settings and
            recent requests.
          </p>
          {busy === "ask" && (
            <p role="status" className="flex gap-2 text-volt">
              <LoaderCircle className="animate-spin" size={18} />
              Editing your preview…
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
          {stale && (
            <p role="alert">
              This slide has changed.{" "}
              <button type="button" className={pill} disabled={!!busy} onClick={start}>
                Load current slide
              </button>
            </p>
          )}
        </div>
        <footer className="border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
          <fieldset
            disabled={!!busy || stale || disabled}
            className="space-y-3 min-w-0 disabled:opacity-60"
          >
            {dirty ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  className={pill}
                  onClick={() => {
                    setPreview(base);
                    setHistory([]);
                    showOriginal(false);
                    setError("");
                    write("");
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  className="flex-1 min-h-11 rounded-xl bg-volt text-black font-bold"
                  disabled={original}
                  onClick={() => commit(preview)}
                >
                  {busy === "save" ? "Applying…" : draft ? "Apply to draft" : "Apply to slide"}
                </button>
              </div>
            ) : undo ? (
              <button
                type="button"
                className={pill + " flex gap-2 items-center"}
                onClick={() => commit(undo, true)}
              >
                <Undo2 size={16} />
                Undo last edit
              </button>
            ) : null}
            <div className="flex gap-2 overflow-x-auto">
              {[
                ["Shorten", "Shorten the question without changing its meaning."],
                ["Simplify", "Use clear everyday language."],
                ...(preview.options.length
                  ? [
                      [
                        "Better choices",
                        "Make the wrong choices more plausible but unambiguously incorrect.",
                      ],
                    ]
                  : []),
                ["30 sec", "Set the timer to 30 seconds."],
              ].map(([label, prompt]) => (
                <button
                  type="button"
                  key={label}
                  className={pill + " shrink-0"}
                  onClick={() => {
                    write(prompt);
                    input.current?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2 p-2 rounded-2xl border border-white/15 focus-within:border-volt bg-white/5">
              <textarea
                ref={input}
                className="w-full min-w-0 bg-transparent resize-none p-1 text-base outline-none"
                rows={2}
                maxLength={500}
                aria-label="Slide instruction"
                placeholder={
                  history.length ? "What else should change?" : "How should I edit this slide?"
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
                className="rounded-xl p-3 bg-volt text-black disabled:opacity-40"
                aria-label="Send edit request"
                disabled={!message.trim()}
                onClick={ask}
              >
                <ArrowUp size={19} />
              </button>
            </div>
          </fieldset>
          <p className="text-center text-xs text-slate-400">
            Last 4 exchanges · 30 requests per hour
          </p>
        </footer>
      </SheetContent>
    </Sheet>
  );
}
