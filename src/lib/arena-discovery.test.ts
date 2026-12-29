import { expect, test } from "bun:test";
import {
  catalogueSearch,
  cover,
  uniqueRows,
  spotlightItems,
  groupTopics,
  collectionItems,
} from "./arena-discovery";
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
test("catalogue search filters published Politics by duration, excludes empty quizzes and paginates", () => {
  const items = [0, 10, 12, 30].map((question_count, i) => ({
    id: String(i),
    question_count,
    arena_category: " Politics ",
    title: "World",
    play_count: i,
    time_per_question: 30,
  })) as ArenaListItem[];
  const result = catalogueSearch(items, {
    query: "WORLD",
    filters: { category: "politics", duration_max: 6, sort: "most_played" },
    limit: 1,
  });
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ id: "2", total_count: 2 });
});

test("each Original keeps its unique cover across title changes", async () => {
  const { default: originals } = await import("./original-covers.json");
  expect(new Set(Object.values(originals)).size).toBe(42);
  for (const [id, path] of Object.entries(originals)) {
    expect(cover(id, "Renamed")).toBe(path);
    expect(await Bun.file("public" + path).exists()).toBe(true);
  }
});

test("all launch quizzes have distinct artwork across both collections", async () => {
  const { default: originals } = await import("./original-covers.json");
  const { default: classics } = await import("./classic-covers.json");
  const covers = { ...originals, ...classics };
  expect(Object.keys(covers)).toHaveLength(55);
  const hashes = new Set<string>();
  for (const [id, path] of Object.entries(covers)) {
    expect(cover(id, "Renamed", "Mixed", path)).toBe(path);
    const bytes = await Bun.file("public" + path).arrayBuffer();
    hashes.add(new Bun.CryptoHasher("sha256").update(bytes).digest("hex"));
  }
  expect(hashes.size).toBe(55);
});

test("spotlight leads with new releases then featured picks without duplicates",()=>{
 const quiz=(id:string)=>({id,question_count:10} as ArenaListItem);
 const list=["chess","web","pole","fourth"].map(quiz);
 expect(spotlightItems(list,[quiz("web"),quiz("featured")],list).map(x=>x.id)).toEqual(["chess","web","pole","featured","fourth"]);
 expect(spotlightItems([],[],[{...quiz("empty"),question_count:0}])).toEqual([]);
 expect(spotlightItems([],[],Array.from({length:15},(_,i)=>quiz(String(i))))).toHaveLength(8);
});

test("all 64 Arena quizzes and three Spotlights have distinct local photographs", async () => {
  const { default: originals } = await import("./original-covers.json");
  const { default: classics } = await import("./classic-covers.json");
  const { default: challenges } = await import("./challenge-covers.json");
  const catalogue = { ...originals, ...classics, ...challenges };
  expect(Object.keys(catalogue)).toHaveLength(64);
  const paths = Object.entries(catalogue).map(([id, path]) => {
    expect(path).toMatch(/^\/arena\/(editorial|photos)\/.+\.webp$/);
    expect(cover(id, "Renamed")).toBe(path);
    return path;
  });
  paths.push("/baraka.png", "/premier.jpg", "/arena/editorial/rewind.webp");
  const hashes = new Set<string>();
  for (const path of paths) {
    const bytes = await Bun.file("public" + path).arrayBuffer();
    hashes.add(new Bun.CryptoHasher("sha256").update(bytes).digest("hex"));
  }
  expect(hashes.size).toBe(paths.length);
});
