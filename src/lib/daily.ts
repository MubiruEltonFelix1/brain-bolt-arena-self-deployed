import type { ArenaListItem } from "./arena";

export const DAY = 86400000;
export const dayNumber = (ms = Date.now()) => Math.floor(ms / DAY);
export type Finish = { day: number; id: string; score: number };
type Quiz = Pick<ArenaListItem, "id" | "arena_category">;

export function dailyPlan<T extends Quiz>(catalog: T[], history: Finish[], today: number) {
  const sorted = [...catalog].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const bolt = sorted.length ? sorted[today % sorted.length] : undefined;
  const monday = today - ((today + 3) % 7);
  const days = new Set<number>(),
    daily = new Set<string>(),
    weekly = new Set<string>(),
    played = new Set<string>();
  const byId = new Map(sorted.map((q) => [q.id, q]));
  const interest = new Map<string, number>();
  let best: number | undefined;
  for (const run of history) {
    if (run.day > today) continue;
    days.add(run.day);
    if (run.day === today) daily.add(run.id);
    if (run.day >= monday) weekly.add(run.id);
    if (run.day === today && run.id === bolt?.id) best = Math.max(best ?? run.score, run.score);
    played.add(run.id);
    const category = byId.get(run.id)?.arena_category;
    if (category && run.day > today - 30) interest.set(category, (interest.get(category) ?? 0) + 1);
  }
  let streak = 0;
  const last = days.has(today) ? today : today - 1;
  while (days.has(last - streak)) streak++;
  const weight = (q: T) => interest.get(q.arena_category ?? "") ?? 0;
  const picks = sorted
    .filter((q) => q.id !== bolt?.id && !played.has(q.id) && weight(q) > 0)
    .sort((a, b) => weight(b) - weight(a))
    .slice(0, 4);
  return {
    bolt,
    best,
    streak,
    playedToday: days.has(today),
    daily: daily.size,
    weekly: weekly.size,
    activeDays: [...days].filter((d) => d >= monday).length,
    picks,
  };
}

const key = "brainbolt:guest-daily:v1";
export function guestHistory(): Finish[] {
  const rows: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(rows)) return [];
  return rows.filter(
    (r) => r && Number.isInteger(r.day) && typeof r.id === "string" && Number.isFinite(r.score),
  );
}
export function recordGuest(id: string, score: number) {
  try {
    const day = dayNumber();
    const rows = guestHistory();
    const prior = rows.find((r) => r.day === day && r.id === id);
    if (prior) rows.splice(rows.indexOf(prior), 1);
    rows.push({ day, id, score: Math.max(prior?.score ?? score, score) });
    localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    /* Private browsing can disable storage. Results remain playable. */
  }
}

export function resultMessage(
  origin: string,
  id: string,
  title: string,
  score: number,
  streak?: number,
) {
  const text =
    "I scored " +
    score +
    " points on " +
    title +
    " in BrainBolt." +
    (streak ? " " + streak + "-day streak!" : "") +
    " Can you beat me? " +
    origin +
    "/arena/" +
    encodeURIComponent(id);
  return { text, whatsapp: "https://wa.me/?text=" + encodeURIComponent(text) };
}
