import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { question, title, feature } from "./baraka";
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
