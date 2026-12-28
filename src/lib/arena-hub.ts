import type { ArenaListItem } from "./arena";
export type Signal = { quiz_id: string; creator_key: string; recent_runs: number };
export function discovery(items: ArenaListItem[], signals: Signal[]) {
  const byId = new Map(signals.map((s) => [s.quiz_id, s]));
  const creators = new Map<string, { id: string; name: string; items: ArenaListItem[] }>();
  const all = items.map((item) => {
    const meta = byId.get(item.id);
    if (!meta) return item;
    const name =
      meta.creator_key === "originals"
        ? "BrainBolt Originals"
        : item.creator_name?.trim() || "Arena creator";
    const row = { ...item, creator_name: name, trend_score: Number(meta.recent_runs) };
    const profile = creators.get(meta.creator_key) ?? {
      id: meta.creator_key,
      name,
      items: [] as ArenaListItem[],
    };
    profile.items.push(row);
    creators.set(profile.id, profile);
    return row;
  });
  const trending = all
    .filter((q) => byId.has(q.id) && q.trend_score > 0)
    .sort((a, b) => b.trend_score - a.trend_score || b.play_count - a.play_count);
  return { all, creators: [...creators.values()], trending };
}
export const themes = [
  ["stadium", "Stadium nights", "football", "Sports", "Gaming"],
  ["earth", "Around the world", "travel", "Geography", "Uganda", "Africa", "Politics"],
  ["screen", "Pop culture", "cinema", "Entertainment", "Music"],
  ["lab", "Science lab", "science", "Science", "Space", "Health", "Technology", "Animals"],
  ["mind", "Mind games", "books", "Mathematics", "English", "Trivia", "Mixed", "Business"],
] as const;
export function collections(all: ArenaListItem[]) {
  return themes
    .map(([id, name, art, ...topics]) => ({
      id,
      name,
      art,
      items: all.filter((q) => topics.some((t) => q.arena_category === t)),
    }))
    .filter((c) => c.items.length);
}
export function suggested(
  all: ArenaListItem[],
  interests: string[],
  saved: string[],
  played: Map<string, number>,
) {
  const topics = new Set(interests);
  const bookmarks = new Set(saved);
  const savedTopics = new Set(
    all
      .filter((q) => bookmarks.has(q.id))
      .map((q) => q.arena_category)
      .filter(Boolean),
  );
  const weight = (q: ArenaListItem) =>
    Number(topics.has(q.arena_category ?? "")) * 2 + Number(savedTopics.has(q.arena_category));
  return all
    .filter((q) => !played.has(q.id) && !bookmarks.has(q.id) && weight(q) > 0)
    .sort(
      (a, b) =>
        weight(b) - weight(a) || b.trend_score - a.trend_score || b.play_count - a.play_count,
    )
    .slice(0, 8);
}
