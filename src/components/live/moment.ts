import { computePointsBreakdown } from "@/lib/game";

export type Rival = {
  id: string;
  nickname: string;
  avatar_id: string | null;
  rank: number;
  score: number;
};

export function headline(rows: Rival[], before: Map<string, number>) {
  const [first, second] = rows;
  if (!first) return null;
  const old = before.get(first.id);
  if (old && old > 1 && first.rank === 1 && first.score > 0)
    return { title: "New leader", text: first.nickname + " jumps from #" + old + " to first." };
  let gain = 0,
    climber = "";
  for (const row of rows) {
    const up = (before.get(row.id) ?? row.rank) - row.rank;
    if (up > gain && row.score > 0) {
      gain = up;
      climber = row.nickname;
    }
  }
  if (gain >= 2)
    return { title: "Biggest climb", text: climber + " moves up " + gain + " places." };
  if (second && first.score === second.score)
    return {
      title: "Level on points",
      text:
        first.nickname +
        " and " +
        second.nickname +
        " both have " +
        first.score.toLocaleString() +
        ".",
    };
  if (second && first.score - second.score <= 100)
    return {
      title: "Close race",
      text: "Just " + (first.score - second.score) + " pts between first and second.",
    };
  return {
    title: "Out in front",
    text: first.nickname + " leads with " + first.score.toLocaleString() + " pts.",
  };
}
export function pressure(seconds: number, active: boolean) {
  if (!active || seconds > 10) return undefined;
  return seconds <= 0 ? "expired" : seconds <= 2 ? "last" : seconds <= 5 ? "warn" : "pulse";
}
// Only display a split that reconciles exactly to the awarded total.
export function verifiedSplit(
  points: number,
  responseMs: number | undefined,
  timeLimitMs: number,
  basePoints: number,
  streak: number,
) {
  if (!points || responseMs == null || responseMs < 0 || timeLimitMs <= 0 || basePoints <= 0)
    return null;
  const parts = computePointsBreakdown({
    isCorrect: true,
    responseMs,
    timeLimitMs,
    basePoints,
    streak: Math.max(0, streak - 1),
  });
  return parts.total === points ? parts : null;
}
