import challenges from "./challenge-covers.json";
import originals from "./original-covers.json";
import classics from "./classic-covers.json";
import type { ArenaListItem } from "./arena";

const quizCovers = new Map(Object.entries({ ...originals, ...classics, ...challenges }));

const topics: [RegExp, string[]][] = [
  [/basketball|\bnba\b/i, ["basketball"]],
  [/football|soccer|premier league|fifa/i, ["football"]],
  [/sport/i, ["football", "basketball"]],
  [/planet|astronomy|space|solar/i, ["space", "earth"]],
  [/wildlife|lion|animal|zoology/i, ["animals"]],
  [/cinema|movie|film/i, ["cinema"]],
  [/music|song|concert/i, ["music"]],
  [/entertainment/i, ["cinema", "music"]],
  [/tech|coding|computer|digital|\bai\b/i, ["tech", "earth"]],
  [/history|ancient|rome/i, ["history", "books"]],
  [/world leaders|geopolitic/i, ["earth"]],
  [/city|cities|capital|politic/i, ["city", "earth"]],
  [/geography|world|travel|tourism/i, ["earth", "travel", "nature"]],
  [/biology|nature|environment|plant/i, ["nature", "science"]],
  [/chemistry|laboratory/i, ["science"]],
  [/science|physics/i, ["science", "space"]],
  [/paint|\barts?\b|design/i, ["art"]],
  [/language|book|literature|bible|english/i, ["books"]],
];

export function cover(key: string, title: string, category = "", previous = "") {
  const original = quizCovers.get(key);
  if (original) return original;
  const options = topics.find(([test]) => test.test(title))?.[1] ??
    topics.find(([test]) => test.test(category))?.[1] ?? [
      "art",
      "books",
      "travel",
      "earth",
      "city",
    ];
  const hash = Array.from(key).reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
  const index = hash % options.length;
  const path = (i: number) => "/arena/photos/" + options[i % options.length] + ".webp";
  return path(index) === previous ? path(index + 1) : path(index);
}

export function uniqueRows(rows: [string, ArenaListItem[]][]) {
  const seen = new Set<string>();
  return rows
    .map(([name, items]) => ({
      name,
      items: items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      }),
    }))
    .filter((row) => row.items.length);
}

export function topicKey(label: string) {
  return label.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function groupTopics(items: ArenaListItem[]) {
  const groups = new Map<string, { label: string; items: ArenaListItem[] }>();
  const seen = new Set<string>();
  for (const item of items) {
    const label = item.arena_category?.trim().replace(/\s+/g, " ");
    if (!label || seen.has(item.id)) continue;
    seen.add(item.id);
    const key = topicKey(label);
    const group = groups.get(key) ?? { label, items: [] as ArenaListItem[] };
    group.items.push(item);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label));
}

export function collectionItems(items: ArenaListItem[], difficulty: string, order: string) {
  const list = items.filter((q) => !difficulty || q.difficulty?.toLowerCase() === difficulty);
  if (order === "popular") list.sort((a, b) => b.play_count - a.play_count);
  if (order === "updated")
    list.sort((a, b) => Date.parse(b.last_updated) - Date.parse(a.last_updated));
  return list;
}

// Older deployments can still have a broken search RPC. Search only the
// published catalogue already available to this viewer.
export function catalogueSearch(
  items: ArenaListItem[],
  args: {
    query?: string;
    filters?: import("./arena").ArenaSearchFilters;
    limit?: number;
    offset?: number;
  },
) {
  const f = args.filters ?? {};
  const tokens = (text: string) =>
    text
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const terms = tokens(args.query ?? "");
  const rows = items.filter(
    (q) =>
      q.question_count > 0 &&
      (!f.category || topicKey(q.arena_category ?? "") === topicKey(f.category)) &&
      (!f.difficulty || q.difficulty?.toLowerCase() === f.difficulty) &&
      (f.duration_max == null ||
        (q.estimated_duration_minutes ??
          Math.max(1, Math.round((q.question_count * q.time_per_question) / 60))) <=
          f.duration_max) &&
      terms.every((term) =>
        tokens([q.title, q.description, q.arena_category, q.tags, q.creator_name].join(" ")).some(
          (word) => word.includes(term),
        ),
      ),
  );
  if (terms.length && (!f.sort || f.sort === "featured")) {
    const score = (q: ArenaListItem) =>
      terms.filter((t) => tokens(q.title).some((w) => w.startsWith(t))).length;
    rows.sort((a, b) => score(b) - score(a));
  }
  if (f.sort === "newest")
    rows.sort((a, b) => Date.parse(b.last_updated) - Date.parse(a.last_updated));
  if (f.sort === "most_played") rows.sort((a, b) => b.play_count - a.play_count);
  if (f.sort === "trending") rows.sort((a, b) => b.trend_score - a.trend_score);
  const start = Math.max(0, args.offset ?? 0);
  return rows
    .slice(start, start + Math.min(items.length, Math.max(1, args.limit ?? 24)))
    .map((q) => ({ ...q, total_count: rows.length }));
}

// The releases RPC is publication-ordered. Edits to old quizzes shouldn't make them new.
export function spotlightItems(
  releases: ArenaListItem[],
  featured: ArenaListItem[],
  catalogue: ArenaListItem[],
) {
  const seen = new Set<string>();
  return [...releases.slice(0, 3), ...featured.slice(0, 3), ...releases, ...catalogue]
    .filter((q) => {
      if (q.question_count < 1 || seen.has(q.id)) return false;
      seen.add(q.id);
      return true;
    })
    .slice(0, 8);
}
