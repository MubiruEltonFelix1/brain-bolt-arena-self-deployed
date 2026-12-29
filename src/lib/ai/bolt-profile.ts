import { z } from "zod";
import { styles } from "./bolt-memory";
import type { CompetitionRow } from "../player-stats";
import type { ArenaListItem } from "../arena";

export const focuses = ["Understanding", "Recall", "Speed", "Exam prep"] as const;
export const preferences = z.object({
  style: z.enum(styles),
  focus: z.enum(focuses),
  use_results: z.boolean(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  style: "Balanced",
  focus: "Understanding",
  use_results: false,
};
const directions = {
  Understanding: "Build intuition through examples.",
  Recall: "Use memory cues and active recall.",
  Speed: "Teach short, reliable solving strategies.",
  "Exam prep": "Highlight common exam traps and test understanding.",
};
export function coachingContext(profile: Preferences, summary?: string, warmup = false) {
  return [
    directions[profile.focus],
    warmup && "Pre-game warm-up. Avoid spoilers.",
    profile.use_results ? summary : undefined,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);
}
type Result = Pick<
  CompetitionRow,
  "quiz_id" | "completed_at" | "session_id" | "accuracy_percentage"
>;
type Quiz = Pick<ArenaListItem, "id" | "arena_category">;
const mean = (runs: Result[]) =>
  Math.round(runs.reduce((sum, r) => sum + r.accuracy_percentage, 0) / runs.length);

// Compare equal-sized windows. For subject rankings each quiz gets a single vote.
export function insights(items: Quiz[], rows: Result[]) {
  const catalog = new Map(items.map((q) => [q.id, q.arena_category?.trim()]));
  const solo = rows
    .filter(
      (r) =>
        !r.session_id &&
        Number.isFinite(r.accuracy_percentage) &&
        r.accuracy_percentage >= 0 &&
        r.accuracy_percentage <= 100 &&
        Number.isFinite(Date.parse(r.completed_at)),
    )
    .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));
  const recent = solo.slice(0, 5);
  const accuracy = recent.length ? mean(recent) : null;
  const change = accuracy !== null && solo.length >= 10 ? accuracy - mean(solo.slice(5, 10)) : null;
  const seen = new Set<string>();
  const groups = new Map<string, { name: string; runs: Result[] }>();
  for (const r of solo) {
    const name = catalog.get(r.quiz_id);
    if (!name || seen.has(r.quiz_id)) continue;
    seen.add(r.quiz_id);
    const key = name.toLowerCase();
    const group = groups.get(key) ?? { name, runs: [] };
    group.runs.push(r);
    groups.set(key, group);
    if (seen.size === 20) break;
  }
  const ranked = [...groups.values()]
    .filter((g) => g.runs.length >= 2)
    .map((g) => ({
      name: g.name,
      count: g.runs.length,
      score: mean(g.runs),
      quiz: [...g.runs].sort((a, b) => a.accuracy_percentage - b.accuracy_percentage)[0].quiz_id,
    }))
    .sort((a, b) => a.score - b.score);
  const low = ranked[0],
    high = ranked.at(-1);
  const review = low && low.score < 80 ? low : null;
  const strength = high && high.score >= 80 ? high : null;
  const summary = [
    accuracy !== null &&
      `Last ${recent.length} solo ${recent.length === 1 ? "attempt" : "attempts"} averaged ${accuracy}%.`,
    change !== null && `Change vs previous five: ${change} percentage points.`,
    strength &&
      `Strong: ${strength.name.slice(0, 50)} ${strength.score}% across ${strength.count} quizzes.`,
    review &&
      `Review: ${review.name.slice(0, 50)} ${review.score}% across ${review.count} quizzes.`,
  ]
    .filter(Boolean)
    .join(" ");
  return { accuracy, count: recent.length, change, review, strength, summary };
}
