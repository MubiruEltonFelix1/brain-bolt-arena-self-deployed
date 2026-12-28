import type { CompetitionRow } from "./player-stats";
import { rankedPlace, playerProgress } from "./progression";
import { dailyPlan, dayNumber } from "./daily";

export type PassportRun = CompetitionRow & { category?: string | null };

// History is newest first. Each quiz contributes once to its subject.
export function passport(rows: PassportRun[], today = dayNumber()) {
  const runs = [...new Map(rows.map((r) => [r.id, r])).values()];
  const ranked = runs.filter((r) => rankedPlace(r) > 0).slice(0, 20);
  const rating = ranked.length
    ? Math.round(
        (100 *
          ranked.reduce(
            (n, r) => n + (r.total_participants - r.final_rank) / (r.total_participants - 1),
            0,
          )) /
          ranked.length,
      )
    : null;
  const solo = runs.filter((r) => !r.session_id);
  const { streak } = dailyPlan(
    [],
    solo.map((r) => ({
      id: r.quiz_id,
      day: dayNumber(Date.parse(r.completed_at)),
      score: r.final_score,
    })),
    today,
  );
  const subjects = new Map<string, { name: string; sum: number; count: number }>();
  const seen = new Set<string>();
  for (const run of runs) {
    const name = run.category?.trim();
    if (!name || !run.quiz_id || seen.has(run.quiz_id) || !Number.isFinite(run.accuracy_percentage))
      continue;
    seen.add(run.quiz_id);
    const key = name.toLowerCase();
    const group = subjects.get(key) ?? { name, sum: 0, count: 0 };
    group.sum += Math.max(0, Math.min(100, run.accuracy_percentage));
    group.count++;
    subjects.set(key, group);
  }
  const topics = [...subjects.values()]
    .map((s) => ({ ...s, accuracy: Math.round(s.sum / s.count) }))
    .sort((a, b) => b.accuracy - a.accuracy || b.count - a.count);
  return { ...playerProgress(runs), topics, rating, matched: ranked.length, streak };
}
