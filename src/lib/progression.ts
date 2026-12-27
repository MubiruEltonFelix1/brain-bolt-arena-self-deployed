import type { CompetitionRow } from "./player-stats";

type Run = Pick<CompetitionRow, "id" | "quiz_id" | "final_rank" | "total_participants" | "accuracy_percentage">;

export const LEVEL_XP = 250;

export function rankedPlace(run: Pick<Run, "final_rank" | "total_participants">) {
  return run.total_participants > 1 && run.final_rank >= 1 && run.final_rank <= run.total_participants
    ? run.final_rank : 0;
}

export function runXP(accuracy: number, place = 0) {
  const percent = Number.isFinite(accuracy) ? Math.min(100, Math.max(0, accuracy)) : 0;
  return 50 + 5 * Math.floor(percent / 10) + (place === 1 ? 25 : place === 2 || place === 3 ? 10 : 0);
}

export function playerProgress(rows: Run[]) {
  const runs = [...new Map(rows.map(r => [r.id, r])).values()];
  const medals = [0, 0, 0];
  let xp = 0;
  for (const run of runs) {
    const place = rankedPlace(run);
    if (place && place <= 3) medals[place - 1]++;
    xp += runXP(run.accuracy_percentage, place);
  }
  const level = Math.floor(xp / LEVEL_XP) + 1;
  const tiers: [number, string][] = [[1, "Rookie"], [5, "Explorer"], [10, "Challenger"],
    [20, "Brainiac"], [35, "Elite"], [50, "Mastermind"], [100, "Bolt Legend"]];
  const title = tiers.filter(([min]) => level >= min).at(-1)![1];
  const nextTitle = tiers.find(([min]) => level < min);
  const quizzes = new Set(runs.map(r => r.quiz_id).filter(Boolean)).size;
  const badges = [
    { name: "First spark", goal: "Finish a game", value: runs.length, target: 1 },
    { name: "Trailblazer", goal: "Play 5 different quizzes", value: quizzes, target: 5 },
    { name: "Sharp mind", goal: "Reach 90% accuracy in 3 games", value: runs.filter(r => r.accuracy_percentage >= 90).length, target: 3 },
    { name: "Flawless", goal: "Score 100% accuracy", value: runs.filter(r => r.accuracy_percentage === 100).length, target: 1 },
    { name: "Champion", goal: "Win a multiplayer game", value: medals[0], target: 1 },
    { name: "Regular", goal: "Finish 25 games", value: runs.length, target: 25 },
  ];
  return { xp, level, title, nextTitle, medals, quizzes, badges, progress: xp % LEVEL_XP };
}
