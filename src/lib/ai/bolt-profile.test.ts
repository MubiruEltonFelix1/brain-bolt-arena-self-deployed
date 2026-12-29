import { test, expect } from "bun:test";
import { insights, coachingContext, defaults, preferences } from "./bolt-profile";
const catalog = ["Art", " art ", "Sport", "Sport"].map((arena_category, i) => ({
  id: String(i),
  arena_category,
}));
const run = (i: number, score: number, age = i) => ({
  quiz_id: String(i),
  accuracy_percentage: score,
  completed_at: new Date(100000 - age * 1000).toISOString(),
  session_id: "",
});
test("latest solo attempt per quiz wins and repeated quizzes cannot unlock a topic", () => {
  const rows = [run(0, 0, 9), run(0, 100), run(1, 80), run(2, 70), run(3, 30)];
  expect(insights(catalog, [rows[0], rows[1]]).strength).toBeNull();
  const result = insights(catalog, rows);
  expect(result.strength).toMatchObject({ name: "Art", count: 2, score: 90 });
  expect(result.review).toMatchObject({ name: "Sport", count: 2, score: 50, quiz: "3" });
  expect(result.change).toBeNull();
});
test("compares full groups chronologically and ignores bad data and hosted games", () => {
  const rows = Array.from({ length: 10 }, (_, i) => run(i, i < 5 ? 60 : 80)).reverse();
  const junk = [
    run(1, 101),
    run(1, NaN),
    { ...run(1, 99), completed_at: "invalid" },
    { ...run(0, 100), session_id: "live" },
  ];
  expect(insights(catalog, junk).accuracy).toBeNull();
  expect(insights(catalog, [...rows, ...junk])).toMatchObject({ accuracy: 60, change: -20 });
  expect(insights(catalog, rows.slice(1)).change).toBeNull();
});
test("limits distinct samples and keeps the 80 percent boundary consistent", () => {
  const items = Array.from({ length: 22 }, (_, i) => ({ id: String(i), arena_category: "Sport" }));
  const stats = insights(
    items,
    items.map((_, i) => run(i, i < 20 ? 80 : 0)),
  );
  expect(stats.strength).toMatchObject({ count: 20, score: 80 });
  expect(stats.review).toBeNull();
});
test("restricts saved fields and requires opt in for result summaries", () => {
  expect(preferences.parse({ ...defaults, chat: "private" })).toEqual(defaults);
  expect(preferences.safeParse({ ...defaults, focus: "invented" }).success).toBe(false);
  expect(coachingContext(defaults, "82%")).not.toContain("82%");
  expect(coachingContext(defaults, "82%", true)).toContain("Avoid spoilers");
  expect(coachingContext({ ...defaults, use_results: true, focus: "Recall" }, "82%")).toContain(
    "active recall. 82%",
  );
  expect(coachingContext({ ...defaults, use_results: true }, "a".repeat(600))).toHaveLength(500);
});
