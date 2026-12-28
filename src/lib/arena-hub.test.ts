import { test, expect } from "bun:test";
import type { ArenaListItem } from "./arena";
import { catalogueSearch } from "./arena-discovery";
import { discovery, collections, suggested } from "./arena-hub";

const items = Array.from(
  { length: 64 },
  (_, i) =>
    ({
      id: String(i),
      title: i === 63 ? "São Paulo • Derby" : "Round " + i,
      question_count: 8,
      arena_category: i < 32 ? "Sports" : "Music",
      creator_name: "Alex",
      tags: "quiz;club",
      trend_score: 900,
      play_count: i,
    }) as ArenaListItem,
);
test("matching display names stay separate and only recent finishes trend", () => {
  const { creators, trending } = discovery(items, [
    { quiz_id: "1", creator_key: "1", recent_runs: 0 },
    { quiz_id: "2", creator_key: "2", recent_runs: 12 },
    { quiz_id: "3", creator_key: "originals", recent_runs: 15 },
  ]);
  expect(creators).toHaveLength(3);
  expect(creators[2].name).toBe("BrainBolt Originals");
  expect(trending.map((q) => q.id)).toEqual(["3", "2"]);
});
test("multi-word searches combine creator, tags and accent-insensitive title across the full catalogue", () => {
  expect(catalogueSearch(items, { query: "derby alex sao club" })[0].id).toBe("63");
  expect(catalogueSearch(items, { limit: items.length })).toHaveLength(64);
  expect(catalogueSearch(items, { query: "derby", filters: { category: "Sports" } })).toHaveLength(
    0,
  );
});
test("a saved topic recommends other titles and excludes finished quizzes", () => {
  const list = suggested(items, [], ["31"], new Map([["30", 0]]));
  expect(list.length).toBeGreaterThan(0);
  expect(list.every((q) => Number(q.id) < 30)).toBe(true);
  expect(suggested(items, ["Music"], [], new Map())[0].arena_category).toBe("Music");
});
test("collections skip empty themes and retain topic boundaries", () => {
  const c = collections(items);
  expect(c.map((s) => s.id)).toEqual(["stadium", "screen"]);
  expect(c[0].items).toHaveLength(32);
});
