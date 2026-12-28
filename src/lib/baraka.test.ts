import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { question, title, feature, kinds, changeKind, blankSlide } from "./baraka";
const seed = JSON.parse(
  readFileSync("supabase/migrations/20261231090000_baraka.sql", "utf8").split("$seed$")[1],
);
test("all questions editable and timed", () => {
  expect(seed.length).toBe(feature.question_count);
  for (const q of seed) expect(question.safeParse(q).success).toBe(true);
  expect(title(15)).toBe("Baraka Royalty");
});
test("reject invalid edits", () => {
  for (const q of [
    { ...seed[1], key: ["91", "20"] },
    { ...seed[8], targets: [] },
    { ...seed[14], key: ["NANA"] },
    { ...seed[0], seconds: 0 },
  ])
    expect(question.safeParse(q).success).toBe(false);
});
test("changing slide format keeps the prompt and clears stale matching labels", () => {
  for (const kind of kinds) {
    const slide = changeKind(seed[8], kind);
    expect(slide.prompt).toBe(seed[8].prompt);
    expect(slide.kind).toBe(kind);
    if (kind !== "Match") expect(slide.targets).toBeUndefined();
  }
  expect(question.safeParse(blankSlide()).success).toBe(false);
  expect(changeKind(seed[8], "Map pin").key).toEqual(["", ""]);
});
test("fan titles scale with published length", () => {
  for (const n of [1, 12, 16, 60]) {
    expect(title(n, n)).toBe("Baraka Royalty");
    expect(title(n - 1, n)).not.toBe("Baraka Royalty");
  }
  expect(title(8, 10)).toBe(title(12, 15));
});
