import { expect, test } from "bun:test";
import { cover, uniqueRows, groupTopics, collectionItems } from "./arena-discovery";
import type { ArenaListItem } from "./arena";

test("a specific title takes priority over a broad category", () => {
  expect(cover("a", "Football Fever", "Entertainment")).toEndWith("football.webp");
  expect(cover("b", "Chemistry lab", "Science")).toEndWith("science.webp");
});
test("alternate adjacent covers when multiple photos fit", () => {
  const first = cover("1", "Sports");
  expect(cover("1", "Sports", "", first)).not.toBe(first);
});
test("keep the first placement and omit empty shelves", () => {
  const [a, b] = ["a", "b"].map((id) => ({ id }) as ArenaListItem);
  expect(
    uniqueRows([
      ["Featured", [a]],
      ["New", [a, b]],
      ["All", [b]],
    ]),
  ).toEqual([
    { name: "Featured", items: [a] },
    { name: "New", items: [b] },
  ]);
});

test("Politics merges case and spacing variants, excludes duplicates and blank topics", () => {
  const items = ["Politics", " politics ", "", "POLITICS"].map(
    (arena_category, i) => ({ arena_category, id: String(i % 3) }) as ArenaListItem,
  );
  expect(groupTopics(items)).toEqual([{ label: "Politics", items: items.slice(0, 2) }]);
});
test("sorting and filtering preserve catalogue order", () => {
  const items = [
    { difficulty: "easy", play_count: 1 },
    { difficulty: "hard", play_count: 4 },
  ] as ArenaListItem[];
  expect(collectionItems(items, "", "popular")[0].difficulty).toBe("hard");
  expect(collectionItems(items, "easy", "")).toEqual([items[0]]);
  expect(items[0].difficulty).toBe("easy");
});
