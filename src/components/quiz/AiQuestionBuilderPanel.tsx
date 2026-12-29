import { BoltStudio } from "./BoltStudio";
import { draftPatch, project } from "@/lib/ai/studio";
import { DraftSlides } from "./DraftSlides";
import { MobileIcon } from "@/components/MobileIcon";
// AI Question Builder panel.
//
// Renders inside src/routes/quizzes.$id.tsx — sits next to the existing
// `+ ADD`, `IMPORT CSV`, `Enable all` / `Exclude all` controls. Clicking
// `AI Generate` expands the panel inline (NOT a modal — modals are cramped
// at 390px per §20 of the brief).
//
// Flow:
//   1. Creator fills structured fields + optional natural-language note.
//   2. Click Generate -> calls generateQuestions serverFn.
//   3. Draft appears as editable cards below the form.
//   4. Per-card: edit / regenerate / remove / exclude.
//   5. Click "Add to Quiz" -> inserts each kept card via the existing
//      supabase.from("questions").insert(...) path with is_playable=false.
//
// The panel calls the AI service through createServerFn (provider-agnostic).
// The panel NEVER knows the provider name, model ID, or AWS keys.

import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { generateQuestions, regenerateQuestion } from "@/lib/api/ai.functions";
import {
  FRIENDLY_MESSAGES,
  SUPPORTED_AI_TYPES,
  type AiErrorCode,
  type SupportedAiType,
  type Difficulty,
} from "@/lib/ai/types";
import { validateQuiz } from "@/lib/quiz/validate";
import { questionToDbRow } from "@/lib/quiz/validate";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { getQuestionType } from "@/lib/question-registry";
import { toastError } from "@/lib/errors";

type DraftQuestion = import("@/lib/quiz/validate").BrainBoltQuestion;

type DraftState = {
  questions: DraftQuestion[];
  excluded: Set<number>;
  warnings: string[];
};

type Props = {
  initialReview?: Pick<DraftState, "questions" | "warnings">;
  initialInstructions?: string;
  /** Quiz id — passed to serverFn as authorization scope. */
  quizId: string;
  /** Inserted-position helper from the editor (passes the existing next index). */
  startPosition: number;
  /**
   * Called when the creator accepts the draft — the panel already inserted
   * the rows via supabase and passes the returned DB rows back. The parent
   * should append them to its local state so they appear in the editor's
   * per-question cards.
   */
  onInsert: (rows: Array<Record<string, unknown>>) => Promise<void> | void;
  /** Total questions currently in the editor (used for the "Add to Quiz" CTA label). */
  currentQuestionCount: number;
};

export function AiQuestionBuilderPanel({
  quizId,
  initialReview,
  initialInstructions,
  startPosition,
  onInsert,
  currentQuestionCount,
}: Props) {
  const [open, setOpen] = useState(Boolean(initialReview));
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [types, setTypes] = useState<SupportedAiType[]>(["mcq", "true_false"]);
  const [instructions, setInstructions] = useState(initialInstructions ?? "");

  // In-flight guards. useRef (not state) so the guard is synchronous and
  // survives the React batch — a double-click on "Generate" or "Add to Quiz"
  // must not fire two parallel Bedrock calls or two parallel inserts.
  // The `questions` table has no UNIQUE(quiz_id, position), so duplicate
  // inserts would create duplicate rows.
  const generatingRef = useRef(false);
  const acceptingRef = useRef(false);
  const regeneratingRef = useRef(false);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(
    initialReview ? { ...initialReview, excluded: new Set<number>() } : null,
  );
  const [error, setError] = useState<AiErrorCode | null>(null);

  const locked = regeneratingIdx !== null || saving;
  function toggleType(t: SupportedAiType) {
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  function showFriendlyError(code: AiErrorCode) {
    toast.error(FRIENDLY_MESSAGES[code]);
  }

  async function onGenerate() {
    if (generatingRef.current || locked) return;
    if (!topic.trim()) {
      toast.error("Tell Brain Bolt AI what topic to generate questions about.");
      return;
    }
    if (types.length === 0) {
      toast.error("Pick at least one question type.");
      return;
    }
    generatingRef.current = true;
    setGenerating(true);
    setError(null);
    setDraft(null);
    try {
      const result = await generateQuestions({
        data: {
          quizId,
          topic: topic.trim(),
          count,
          difficulty,
          types,
          instructions: instructions.trim() || undefined,
        },
      });
      if (result.error || !result.draft) {
        setError(result.error ?? "unknown");
        showFriendlyError(result.error ?? "unknown");
        return;
      }
      // Defense in depth: validate once more on the client before showing.
      const report = validateQuiz(result.draft);
      if (!report.valid) {
        setError("validation_failed");
        showFriendlyError("validation_failed");
        return;
      }
      setDraft({
        questions: result.draft.questions,
        excluded: new Set(),
        warnings: result.warnings ?? [],
      });
      if (result.warnings && result.warnings.length > 0) {
        for (const w of result.warnings) toast.message(w, { duration: 6000 });
      }
    } catch (e) {
      console.error("[AiQuestionBuilderPanel] generateQuestions failed", e);
      setError("unknown");
      showFriendlyError("unknown");
    } finally {
      setGenerating(false);
      generatingRef.current = false;
    }
  }

  async function onRegenerate(idx: number) {
    if (regeneratingRef.current) return;
    const target = draft?.questions[idx];
    if (!target) return;
    regeneratingRef.current = true;
    setRegeneratingIdx(idx);
    try {
      const result = await regenerateQuestion({
        data: {
          quizId,
          replace: target,
          instructions: instructions.trim() || undefined,
        },
      });
      if (result.error || !result.question) {
        showFriendlyError(result.error ?? "unknown");
        return;
      }
      // Same-type check is enforced server-side too.
      if (result.question.type !== target.type) {
        showFriendlyError("validation_failed");
        return;
      }
      setDraft((prev) => {
        if (!prev) return prev;
        const next = [...prev.questions];
        next[idx] = result.question!;
        return { ...prev, questions: next };
      });
    } catch (e) {
      console.error("[AiQuestionBuilderPanel] regenerateQuestion failed", e);
      showFriendlyError("unknown");
    } finally {
      setRegeneratingIdx(null);
      regeneratingRef.current = false;
    }
  }

  function onRemove(idx: number) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = prev.questions.filter((_, i) => i !== idx);
      // Reindex excluded to match the new positions.
      const newExcluded = new Set<number>();
      prev.excluded.forEach((oldIdx) => {
        if (oldIdx < idx) newExcluded.add(oldIdx);
        else if (oldIdx > idx) newExcluded.add(oldIdx - 1);
      });
      return { questions: next, excluded: newExcluded, warnings: prev.warnings };
    });
  }

  function onEditField(idx: number, patch: Partial<DraftQuestion>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.questions];
      next[idx] = { ...next[idx], ...patch } as DraftQuestion;
      return { ...prev, questions: next };
    });
  }

  function onToggleExcluded(idx: number) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = new Set(prev.excluded);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return { ...prev, excluded: next };
    });
  }

  async function onAcceptAll() {
    // Hard guard: prevent duplicate bulk inserts on double-click or
    // laggy-network rapid clicks. The `questions` table has no
    // UNIQUE(quiz_id, position) constraint, so a second successful
    // insert would silently create duplicate AI rows in the user's
    // quiz. The ref (not state) is intentional — state updates are
    // batched in React, so two rapid clicks can both pass a state
    // check before the first one renders.
    if (acceptingRef.current || regeneratingRef.current) return;
    if (!draft) return;
    acceptingRef.current = true;
    setSaving(true);
    try {
      const kept = draft.questions.filter((_, i) => !draft.excluded.has(i));
      if (kept.length === 0) {
        toast.error("No questions to add — every card is excluded or removed.");
        return;
      }
      // Final client-side validation gate (defense in depth).
      const finalReport = validateQuiz({
        title: "AI Draft",
        questions: kept,
      });
      if (!finalReport.valid) {
        showFriendlyError("validation_failed");
        return;
      }
      const rows = kept.map((q, i) => questionToDbRow(q, startPosition + i));
      try {
        // The CSV importer uses an `as any` cast here for the same reason:
        // the inferred row type from questionToDbRow has `geo_region` typed
        // as `{ type, coordinates? } | null` but the DB Json type doesn't
        // accept `unknown` for nested coordinates. The structural shape is
        // correct; the cast only relaxes the recursive Json type check.
        const insertRows = rows.map((r) => ({
          ...r,
          quiz_id: quizId,
          is_playable: false,
        }));

        const { data: inserted, error: insErr } = await supabase
          .from("questions")
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .insert(insertRows as any)
          .select("*");
        if (insErr) {
          toastError(insErr, {
            context: "ai question insert",
            fallback: "We couldn't add the generated questions to your quiz. Please try again.",
          });
          return;
        }
        toast.success(
          `${inserted?.length ?? rows.length} AI-generated questions added. They're excluded from play until you include them.`,
        );
        if (inserted && inserted.length > 0) {
          await onInsert(inserted as Array<Record<string, unknown>>);
        }
        // Reset.
        setDraft(null);
        setTopic("");
        setInstructions("");
        setOpen(false);
      } catch (e) {
        console.error("[AiQuestionBuilderPanel] insert failed", e);
        toast.error("Couldn't add the AI-generated questions to your quiz.");
      }
    } finally {
      acceptingRef.current = false;
      setSaving(false);
    }
  }

  function onDiscard() {
    setDraft(null);
    setError(null);
  }

  return (
    <div className="rounded-2xl min-w-0 border border-border bg-card/40">
      {!initialReview && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="w-full flex items-center justify-between px-4 py-3 font-mono text-xs uppercase hover:text-volt"
        >
          <span className="flex items-center gap-2">
            <span className="text-volt">✦</span> AI Generate Questions
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      )}
      {open && (
        <div className="border-t border-border p-4 space-y-4">
          <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
            ✦ AI-generated draft — review before publishing
          </p>

          {initialReview ? (
            initialReview.warnings.map((w, i) => <p key={i}>{w}</p>)
          ) : (
            <>
              {" "}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-foreground/60">Topic</span>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Genetics"
                    maxLength={200}
                    className="w-full bg-card border border-border p-2 font-sans text-sm focus:outline-none focus:border-volt"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-foreground/60">
                      Count
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={count}
                      onChange={(e) =>
                        setCount(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))
                      }
                      className="w-full bg-card border border-border p-2 font-mono text-sm text-center focus:outline-none focus:border-volt"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-foreground/60">
                      Difficulty
                    </span>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                      className="w-full bg-card border border-border p-2 font-sans text-sm focus:outline-none focus:border-volt"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </label>
                </div>
              </div>
              <fieldset className="space-y-1">
                <legend className="font-mono text-[10px] uppercase text-foreground/60">
                  Question types
                </legend>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {SUPPORTED_AI_TYPES.map((t) => {
                    const checked = types.includes(t);
                    return (
                      <label
                        key={t}
                        className={`flex items-center gap-2 px-3 py-2 border cursor-pointer ${
                          checked
                            ? "border-volt text-volt"
                            : "border-border text-foreground/70 hover:border-foreground/40"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleType(t)}
                          className="accent-volt"
                        />
                        <span className="font-mono text-[11px] uppercase">
                          {getQuestionType(t).label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-foreground/60">
                  Anything else to add? (optional, max 500 chars)
                </span>
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value.slice(0, 500))}
                  rows={2}
                  placeholder="e.g. Make five harder questions on incomplete dominance and include realistic distractors."
                  className="w-full bg-card border border-border p-2 font-sans text-sm focus:outline-none focus:border-volt"
                />
              </label>
              <div className="flex gap-2 flex-wrap items-center">
                <button
                  type="button"
                  onClick={onGenerate}
                  disabled={locked || generating || !topic.trim() || types.length === 0}
                  className="bg-volt text-background font-display text-sm uppercase px-5 py-2.5 skew-cta disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
                  aria-live="polite"
                >
                  {generating && <Loader2 className="w-4 h-4 animate-spin" />}
                  {generating ? "Generating..." : "Generate"}
                </button>
                {draft && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={onDiscard}
                    className="border border-border px-3 py-2 font-mono text-[11px] uppercase hover:border-pink-shock hover:text-pink-shock"
                  >
                    Discard draft
                  </button>
                )}
              </div>
              {error && !draft && (
                <div className="border border-pink-shock/40 bg-pink-shock/5 p-3">
                  <p className="font-mono text-[11px] uppercase text-pink-shock">
                    {FRIENDLY_MESSAGES[error]}
                  </p>
                </div>
              )}
            </>
          )}
          {draft && (
            <div className="space-y-4">
              <DraftSlides questions={draft.questions} excluded={draft.excluded} locked={locked}>
                {(q, i) => (
                  <div className="space-y-3">
                    <BoltStudio
                      draft
                      quizId={quizId}
                      index={i}
                      disabled={locked || generating}
                      source={project(questionToDbRow(q, i))}
                      apply={async (from, to) => {
                        onEditField(i, draftPatch(from, to));
                        return true;
                      }}
                    />
                    <DraftCard
                      index={i}
                      question={q}
                      excluded={draft.excluded.has(i)}
                      regenerating={regeneratingIdx === i}
                      onEdit={(patch) => onEditField(i, patch)}
                      onRegenerate={() => onRegenerate(i)}
                      onRemove={() => {
                        onRemove(i);
                      }}
                      onToggleExcluded={() => onToggleExcluded(i)}
                    />
                  </div>
                )}
              </DraftSlides>{" "}
              <div className="flex gap-2 flex-wrap items-center pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={onAcceptAll}
                  disabled={
                    locked ||
                    draft.questions.length === 0 ||
                    draft.excluded.size === draft.questions.length
                  }
                  className="bg-volt text-background font-display text-sm uppercase px-5 py-2.5 skew-cta disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Add {draft.questions.length - draft.excluded.size} to Quiz
                </button>
                <span className="font-mono text-[10px] text-foreground/40">
                  (added as excluded from play — toggle per question in the editor)
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DraftCard({
  index,
  question,
  excluded,
  regenerating,
  onEdit,
  onRegenerate,
  onRemove,
  onToggleExcluded,
}: {
  index: number;
  question: DraftQuestion;
  excluded: boolean;
  regenerating: boolean;
  onEdit: (patch: Partial<DraftQuestion>) => void;
  onRegenerate: () => void;
  onRemove: () => void;
  onToggleExcluded: () => void;
}) {
  const accent = getQuestionType(question.type).accent;
  return (
    <div
      className={`studio-question rounded-2xl border ${excluded ? "border-border/40 opacity-60" : "border-border"} bg-background/40 p-3 sm:p-5 space-y-4`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`font-mono text-[10px] uppercase tracking-widest text-${accent}`}>
          {index + 1} · <MobileIcon symbol={getQuestionType(question.type).icon} />{" "}
          {getQuestionType(question.type).label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={regenerating}
            aria-label="Regenerate this question"
            className="p-1.5 border border-border hover:border-volt hover:text-volt disabled:opacity-40"
          >
            {regenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove from draft"
            className="p-1.5 border border-border hover:border-pink-shock hover:text-pink-shock"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <textarea
        aria-label="Question text"
        value={question.text}
        onChange={(e) => onEdit({ text: e.target.value })}
        rows={2}
        className="w-full rounded-xl bg-card border border-border p-4 text-center font-bold text-lg sm:text-2xl focus:outline-none focus:border-volt"
      />

      {"options" in question && question.options && (
        <div className="studio-answers grid sm:grid-cols-2 gap-3">
          {question.options.map((opt, i) => (
            <div key={i} className="flex items-center gap-3 border">
              <span className="font-bold">{String.fromCharCode(65 + i)}</span>
              <input
                type="radio"
                aria-label={`Mark answer ${i + 1} correct`}
                name={`correct-${index}`}
                checked={"correctIndex" in question && question.correctIndex === i}
                onChange={() => onEdit({ correctIndex: i } as Partial<DraftQuestion>)}
                className="accent-volt"
              />
              <input
                type="text"
                aria-label={`Answer ${i + 1}`}
                value={opt}
                onChange={(e) => {
                  if (!("options" in question)) return;
                  const next = [...question.options];
                  next[i] = e.target.value;
                  onEdit({ options: next } as Partial<DraftQuestion>);
                }}
                className="min-w-0 w-full bg-black/20 font-semibold p-2"
              />
            </div>
          ))}
        </div>
      )}

      {question.type === "true_false" && (
        <div className="studio-answers grid grid-cols-2 gap-3">
          {[true, false].map((v) => (
            <div key={String(v)} className="flex border">
              <button
                type="button"
                className="w-full font-bold aria-pressed:text-volt"
                aria-pressed={question.correct === v}
                onClick={() => onEdit({ correct: v })}
              >
                {v ? "True" : "False"}
                {question.correct === v ? " ✓" : ""}
              </button>
            </div>
          ))}
        </div>
      )}
      {question.type === "number" && (
        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Correct</span>
            <input
              type="number"
              value={question.correctNumber}
              onChange={(e) =>
                onEdit({ correctNumber: parseFloat(e.target.value) } as Partial<DraftQuestion>)
              }
              className="w-full bg-card border border-border p-1.5 font-mono text-center focus:outline-none focus:border-volt"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Min</span>
            <input
              type="number"
              value={question.min}
              onChange={(e) =>
                onEdit({ min: parseFloat(e.target.value) } as Partial<DraftQuestion>)
              }
              className="w-full bg-card border border-border p-1.5 font-mono text-center focus:outline-none focus:border-volt"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Max</span>
            <input
              type="number"
              value={question.max}
              onChange={(e) =>
                onEdit({ max: parseFloat(e.target.value) } as Partial<DraftQuestion>)
              }
              className="w-full bg-card border border-border p-1.5 font-mono text-center focus:outline-none focus:border-volt"
            />
          </label>
        </div>
      )}

      {question.type === "type" && (
        <div className="space-y-1 text-xs">
          <span className="font-mono text-[10px] uppercase text-foreground/60">
            Accepted answers (semicolon-separated)
          </span>
          <input
            type="text"
            value={question.acceptedAnswers.join(";")}
            onChange={(e) =>
              onEdit({ acceptedAnswers: e.target.value.split(";") } as Partial<DraftQuestion>)
            }
            onBlur={(e) =>
              onEdit({
                acceptedAnswers: e.target.value
                  .split(";")
                  .map((s) => s.trim())
                  .filter(Boolean),
              } as Partial<DraftQuestion>)
            }
            className="w-full bg-card border border-border p-1.5 font-sans focus:outline-none focus:border-volt"
          />
        </div>
      )}

      {question.type === "ordering" && (
        <div className="space-y-1 text-xs">
          <span className="font-mono text-[10px] uppercase text-foreground/60">
            Order (semicolon-separated, first → last)
          </span>
          <input
            type="text"
            value={question.items.join(";")}
            onChange={(e) => onEdit({ items: e.target.value.split(";") } as Partial<DraftQuestion>)}
            onBlur={(e) =>
              onEdit({
                items: e.target.value
                  .split(";")
                  .map((s) => s.trim())
                  .filter(Boolean),
              } as Partial<DraftQuestion>)
            }
            className="w-full bg-card border border-border p-1.5 font-sans focus:outline-none focus:border-volt"
          />
        </div>
      )}

      {question.type === "map_pin" && (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Latitude</span>
            <input
              type="number"
              step="0.0001"
              value={question.lat}
              onChange={(e) =>
                onEdit({ lat: parseFloat(e.target.value) } as Partial<DraftQuestion>)
              }
              className="w-full bg-card border border-border p-1.5 font-mono text-center focus:outline-none focus:border-volt"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Longitude</span>
            <input
              type="number"
              step="0.0001"
              value={question.lng}
              onChange={(e) =>
                onEdit({ lng: parseFloat(e.target.value) } as Partial<DraftQuestion>)
              }
              className="w-full bg-card border border-border p-1.5 font-mono text-center focus:outline-none focus:border-volt"
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 text-sm">
        <label>
          Seconds
          <input
            type="number"
            min={5}
            max={300}
            placeholder="Quiz default"
            className="block bg-card border border-border p-2 w-full"
            value={question.timeLimitSec ?? ""}
            onChange={(e) =>
              onEdit({ timeLimitSec: e.target.value === "" ? undefined : Number(e.target.value) })
            }
          />
        </label>
        {question.type !== "feedback" && (
          <label>
            Points
            <input
              type="number"
              min={1}
              max={100000}
              placeholder="Default"
              className="block bg-card border border-border p-2 w-full"
              value={question.pointValue ?? ""}
              onChange={(e) =>
                onEdit({ pointValue: e.target.value === "" ? undefined : Number(e.target.value) })
              }
            />
          </label>
        )}
      </div>
      {question.type !== "feedback" && (
        <label className="inline-flex items-center gap-2 mr-5 text-sm">
          <input
            type="checkbox"
            checked={question.doublePoints ?? false}
            onChange={(e) => onEdit({ doublePoints: e.target.checked })}
          />
          Double points
        </label>
      )}
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={excluded}
          onChange={onToggleExcluded}
          className="accent-pink-shock"
        />
        Skip this slide on import
      </label>
    </div>
  );
}
