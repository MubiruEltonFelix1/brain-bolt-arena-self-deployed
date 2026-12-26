import { expect, test } from "bun:test";
import { cover, uniqueRows } from "./arena-discovery";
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
