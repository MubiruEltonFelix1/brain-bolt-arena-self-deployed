import { z } from "zod";
import type { QuestionDbRow, BrainBoltQuestion } from "@/lib/quiz/validate";
import { QUESTION_TIME_MIN, QUESTION_TIME_MAX, POINT_VALUE_MAX } from "@/lib/quiz/validate";

const kinds = z.enum([
  "mcq",
  "image_mcq",
  "image_reveal",
  "audio",
  "true_false",
  "ordering",
  "type",
  "number",
  "map_pin",
  "feedback",
]);
const choices = new Set(["mcq", "image_mcq", "image_reveal", "audio"]);
const seconds = z.number().int().min(QUESTION_TIME_MIN).max(QUESTION_TIME_MAX).nullable();
const points = z.number().int().min(0).max(POINT_VALUE_MAX);
const strings = z.array(z.string().max(400)).max(8);
export const slide = z
  .object({
    type: kinds,
    text: z.string().max(1600),
    options: strings,
    correct: z.number().int().nullable(),
    key: z.string().max(800),
    seconds,
    points,
  })
  .strict();
export type Slide = z.infer<typeof slide>;
export const studioInput = z
  .object({
    quizId: z.string().uuid(),
    current: slide,
    request: z.string().trim().min(1).max(500),
    history: z.array(z.object({ request: z.string().max(500), reply: z.string().max(300) })).max(4),
  })
  .strict();
export type StudioInput = z.infer<typeof studioInput>;
export const proposal = z
  .object({
    reply: z.string().trim().min(1).max(300),
    changes: z
      .object({
        text: z.string().trim().min(1).max(1600).optional(),
        options: strings.optional(),
        seconds: seconds.optional(),
        points: points.optional(),
      })
      .strict(),
  })
  .strict();
export type StudioResult = { reply: string; next: Slide } | { error: string };
type Row = Pick<
  QuestionDbRow,
  | "question_type"
  | "text"
  | "correct_index"
  | "options"
  | "accepted_answers"
  | "correct_number"
  | "time_limit_sec"
  | "point_value"
  | "correct_lat"
  | "correct_lng"
> & { geo_region_label?: string | null };
export function project(row: Row): Slide {
  const type = kinds.parse(row.question_type);
  const choice = choices.has(type);
  const key =
    type === "number"
      ? String(row.correct_number ?? "")
      : type === "map_pin"
        ? (row.geo_region_label ?? [row.correct_lat, row.correct_lng].join(", "))
        : type === "type"
          ? row.accepted_answers?.join(" / ")
          : type === "true_false"
            ? row.options[row.correct_index]
            : type === "ordering"
              ? row.options.join(" → ")
              : choice
                ? row.options[row.correct_index]
                : "";
  return {
    type,
    text: row.text,
    options: choice ? row.options : [],
    correct: choice ? row.correct_index : null,
    key: key ?? "",
    seconds: row.time_limit_sec,
    points: row.point_value,
  };
}
export function validateProposal(current: Slide, raw: unknown): StudioResult {
  const parsed = proposal.safeParse(raw);
  const invalid = { error: "Bolt couldn’t make a safe edit. Try a more specific request." };
  if (!parsed.success) return invalid;
  const { changes, reply } = parsed.data;
  if (changes.options) {
    const opts = changes.options;
    if (
      !choices.has(current.type) ||
      opts.length !== current.options.length ||
      current.correct === null ||
      !opts[current.correct]?.trim() ||
      opts[current.correct] !== current.key ||
      opts.some((s) => !s.trim()) ||
      new Set(opts.map((s) => s.trim().toLowerCase())).size !== opts.length
    )
      return invalid;
  }
  if (
    changes.points !== undefined &&
    (current.type === "feedback" || changes.points === 0) &&
    changes.points !== current.points
  )
    return invalid;
  return { reply, next: { ...current, ...changes } };
}
export function rowPatch(from: Slide, to: Slide) {
  const patch: Partial<Pick<QuestionDbRow, "text" | "options" | "time_limit_sec" | "point_value">> =
    {};
  if (from.text !== to.text) patch.text = to.text;
  if (JSON.stringify(from.options) !== JSON.stringify(to.options)) patch.options = to.options;
  if (from.seconds !== to.seconds) patch.time_limit_sec = to.seconds;
  if (from.points !== to.points) patch.point_value = to.points;
  return patch;
}
export function draftPatch(from: Slide, to: Slide): Partial<BrainBoltQuestion> {
  const patch = rowPatch(from, to);
  return {
    ...(patch.text !== undefined ? { text: patch.text } : {}),
    ...(patch.options ? { options: patch.options } : {}),
    ...(patch.time_limit_sec !== undefined
      ? { timeLimitSec: patch.time_limit_sec ?? undefined }
      : {}),
    ...(patch.point_value !== undefined ? { pointValue: patch.point_value } : {}),
  };
}
