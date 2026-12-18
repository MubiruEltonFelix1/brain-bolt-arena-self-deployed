import { supabase } from "@/integrations/supabase/client";
import type { QuickParsedQuestion } from "./quick-parse";
import { isQuestionFlow } from "./sections";
import { starterQuestionToInsertRow, type StarterTemplate } from "./templates";

export async function createQuizFromTemplate(
  userId: string,
  template: StarterTemplate,
): Promise<{ quizId: string | null; error: unknown }> {
  const { data: quiz, error: quizErr } = await supabase
    .from("quizzes")
    .insert({
      owner_principal_id: userId,
      title: template.name,
      description: template.description,
      time_per_question: template.timePerQuestion,
      question_flow: template.questionFlow,
    } as never)
    .select("id")
    .single();

  if (quizErr || !quiz) return { quizId: null, error: quizErr };
  const quizId = quiz.id;

  const sectionIds: string[] = [];
  if (template.questionFlow === "categorized" && template.sections?.length) {
    const { data: secRows, error: secErr } = await supabase
      .from("quiz_sections")
      .insert(
        template.sections.map((title, position) => ({
          quiz_id: quizId,
          title,
          position,
        })),
      )
      .select("id,position")
      .order("position", { ascending: true });
    if (secErr) return { quizId, error: secErr };
    for (const row of (secRows ?? []) as Array<{ id: string }>) {
      sectionIds.push(row.id);
    }
  }

  if (template.questions.length > 0) {
    const rows = template.questions.map((q, idx) =>
      starterQuestionToInsertRow(
        quizId,
        idx,
        q,
        q.section_index != null ? (sectionIds[q.section_index] ?? null) : null,
      ),
    );
    const { error: qErr } = await supabase.from("questions").insert(rows as never);
    if (qErr) return { quizId, error: qErr };
  }

  return { quizId, error: null };
}

export async function createQuizFromQuickPaste(
  userId: string,
  opts: {
    title: string;
    timePerQuestion: number;
    questions: QuickParsedQuestion[];
  },
): Promise<{ quizId: string | null; error: unknown }> {
  const { data: quiz, error: quizErr } = await supabase
    .from("quizzes")
    .insert({
      owner_principal_id: userId,
      title: opts.title.trim(),
      time_per_question: opts.timePerQuestion,
      question_flow: "flat",
    } as never)
    .select("id")
    .single();

  if (quizErr || !quiz) return { quizId: null, error: quizErr };

  if (opts.questions.length > 0) {
    const rows = opts.questions.map((q, idx) => ({
      quiz_id: quiz.id,
      text: q.text,
      options: q.options,
      correct_index: q.correct_index,
      position: idx,
      time_limit_sec: q.time_limit_sec,
      point_value: q.point_value,
      question_type: q.question_type,
      image_url: null,
      double_points: false,
      is_playable: true,
      max_distance_km: 5000,
      accepted_answers: q.accepted_answers,
    }));
    const { error: qErr } = await supabase.from("questions").insert(rows as never);
    if (qErr) return { quizId: quiz.id, error: qErr };
  }

  return { quizId: quiz.id, error: null };
}

export type ClonedQuizSummary = {
  id: string;
  title: string;
  description: string | null;
  time_per_question: number;
  created_at: string;
  question_count: number;
};

export async function duplicateQuizForOwner(
  userId: string,
  sourceQuizId: string,
): Promise<{ quiz: ClonedQuizSummary | null; error: unknown }> {
  const [{ data: srcQuiz, error: srcErr }, { data: srcSections }, { data: srcQuestions }] =
    await Promise.all([
      supabase
        .from("quizzes")
        .select("id,title,description,time_per_question,question_flow")
        .eq("id", sourceQuizId)
        .maybeSingle(),
      supabase
        .from("quiz_sections")
        .select("id,title,position")
        .eq("quiz_id", sourceQuizId)
        .order("position", { ascending: true }),
      supabase
        .from("questions")
        .select("*")
        .eq("quiz_id", sourceQuizId)
        .order("position", { ascending: true }),
    ]);

  if (srcErr || !srcQuiz) return { quiz: null, error: srcErr ?? new Error("Quiz not found") };

  const flow = isQuestionFlow((srcQuiz as { question_flow?: unknown }).question_flow)
    ? (srcQuiz as { question_flow: "flat" | "categorized" }).question_flow
    : "flat";

  const { data: created, error: createErr } = await supabase
    .from("quizzes")
    .insert({
      owner_principal_id: userId,
      title: `${srcQuiz.title} (Copy)`,
      description: srcQuiz.description,
      time_per_question: srcQuiz.time_per_question,
      question_flow: flow,
    } as never)
    .select("id,title,description,time_per_question,created_at")
    .single();

  if (createErr || !created) return { quiz: null, error: createErr };

  const sectionIdMap = new Map<string, string>();
  const sections = (srcSections ?? []) as Array<{ id: string; title: string; position: number }>;
  if (sections.length > 0) {
    const { data: clonedSections, error: secErr } = await supabase
      .from("quiz_sections")
      .insert(
        sections.map((s) => ({
          quiz_id: created.id,
          title: s.title,
          position: s.position,
        })),
      )
      .select("id,position")
      .order("position", { ascending: true });
    if (secErr) return { quiz: null, error: secErr };
    sections.forEach((orig, i) => {
      const cloned = (clonedSections as Array<{ id: string }> | null)?.[i];
      if (cloned) sectionIdMap.set(orig.id, cloned.id);
    });
  }

  const questions = (srcQuestions ?? []) as Array<Record<string, unknown>>;
  if (questions.length > 0) {
    const clonedRows = questions.map((q) => {
      const copy = { ...q };
      delete copy.id;
      delete copy.created_at;
      delete copy.updated_at;
      const oldSec = typeof copy.section_id === "string" ? copy.section_id : null;
      return {
        ...copy,
        quiz_id: created.id,
        section_id: oldSec ? (sectionIdMap.get(oldSec) ?? null) : null,
      };
    });
    const { error: qErr } = await supabase.from("questions").insert(clonedRows as never);
    if (qErr) return { quiz: null, error: qErr };
  }

  return {
    quiz: {
      id: created.id,
      title: created.title,
      description: created.description,
      time_per_question: created.time_per_question,
      created_at: created.created_at,
      question_count: questions.length,
    },
    error: null,
  };
}
