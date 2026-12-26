import type { ArenaListItem } from "./arena";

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
  [/city|cities|capital|politic/i, ["city", "earth"]],
  [/geography|world|travel|tourism/i, ["earth", "travel", "nature"]],
  [/biology|nature|environment|plant/i, ["nature", "science"]],
  [/chemistry|laboratory/i, ["science"]],
  [/science|physics/i, ["science", "space"]],
  [/paint|\barts?\b|design/i, ["art"]],
  [/language|book|literature|bible|english/i, ["books"]],
];

export function cover(key: string, title: string, category = "", previous = "") {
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
