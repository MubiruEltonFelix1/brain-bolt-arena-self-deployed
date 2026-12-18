import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { parseQuickQuestions } from "@/lib/quiz/quick-parse";
import { normalizeSectionTitle, type QuizSection } from "@/lib/quiz/sections";
import { toastError } from "@/lib/errors";
import { toast } from "sonner";

export function QuickPasteImportPanel({
  quizId,
  startPosition,
  sections,
  onImported,
  onClose,
}: {
  quizId: string;
  startPosition: number;
  sections: QuizSection[] | null;
  onImported: (rows: Array<Record<string, unknown>>) => void;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [targetSectionId, setTargetSectionId] = useState<string>("");
  const [importing, setImporting] = useState(false);

  const parsed = parseQuickQuestions(raw);

  async function doImport() {
    if (parsed.questions.length === 0 || importing) return;
    setImporting(true);
    const sectionId = sections && targetSectionId ? targetSectionId : null;
    const rows = parsed.questions.map((q, idx) => ({
      quiz_id: quizId,
      text: q.text,
      options: q.options,
      correct_index: q.correct_index,
      position: startPosition + idx,
      time_limit_sec: q.time_limit_sec,
      point_value: q.point_value,
      question_type: q.question_type,
      image_url: null,
      double_points: false,
      is_playable: true,
      max_distance_km: 5000,
      accepted_answers: q.accepted_answers,
      section_id: sectionId,
    }));

    const { data, error } = await supabase
      .from("questions")
      .insert(rows as never)
      .select("*");
    setImporting(false);
    if (error || !data) {
      toastError(error, { context: "quick paste import", fallback: "Couldn't import questions." });
      return;
    }
    toast.success(`Imported ${data.length} question${data.length === 1 ? "" : "s"}`);
    onImported(data as Array<Record<string, unknown>>);
    setRaw("");
    onClose();
  }

  return (
    <div className="border border-cyan-jolt/30 bg-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-jolt">
            Quick Paste Import
          </p>
          <p className="text-xs text-foreground/60 mt-1">
            Paste tab-separated rows from Google Sheets/Excel, or numbered questions with{" "}
            <code className="text-volt">*</code> or <code className="text-volt">Answer:</code>{" "}
            markers.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="font-mono text-[10px] uppercase text-foreground/50 hover:text-foreground"
        >
          Close
        </button>
      </div>

      <textarea
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        rows={6}
        placeholder={
          "1. Capital of Kenya?\nA) Mombasa\n*B) Nairobi\nC) Kisumu\n\n2. Sun rises in the east.\nAnswer: TRUE"
        }
        className="w-full bg-background border border-border p-3 font-mono text-xs focus:outline-none focus:border-volt"
      />

      {sections && sections.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <label className="font-mono text-[10px] uppercase text-foreground/60">
            Target section
          </label>
          <select
            value={targetSectionId}
            onChange={(e) => setTargetSectionId(e.target.value)}
            className="bg-background border border-border px-3 py-1.5 font-mono text-xs focus:outline-none focus:border-volt"
          >
            <option value="">Ungrouped</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {normalizeSectionTitle(s.title) || "Untitled section"}
              </option>
            ))}
          </select>
        </div>
      )}

      {parsed.warnings.length > 0 && (
        <ul className="border border-amber-spark/30 bg-amber-spark/15 p-3 space-y-1 max-h-28 overflow-y-auto">
          {parsed.warnings.map((w, i) => (
            <li key={i} className="font-mono text-[10px] text-amber-spark">
              ! {w}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="font-mono text-xs uppercase text-foreground/60">
          {parsed.questions.length} ready to import
        </span>
        <button
          type="button"
          disabled={importing || parsed.questions.length === 0}
          onClick={() => void doImport()}
          className="bg-volt text-background font-display text-sm uppercase px-5 py-2.5 skew-cta disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {importing
            ? "Importing..."
            : `Import ${parsed.questions.length} Question${parsed.questions.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </div>
  );
}
