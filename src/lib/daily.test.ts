import { test, expect } from "bun:test";
import { dayNumber, dailyPlan, resultMessage } from "./daily";
const monday = dayNumber(Date.parse("2026-01-05T00:00:00Z"));
const pool = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  arena_category: i < 5 ? "Sports" : "Music",
}));
const run = (offset: number, id = "0", score = 50) => ({ day: monday + offset, id, score });

test("Daily Bolt rotates at UTC midnight, independent of catalogue order", () => {
  const bolt = dailyPlan(pool, [], monday).bolt;
  expect(dailyPlan([...pool].reverse(), [], monday).bolt).toEqual(bolt);
  expect(dailyPlan(pool, [], monday - 1).bolt).not.toEqual(bolt);
  expect(dailyPlan([], [], monday).bolt).toBeUndefined();
  expect(dayNumber(Date.parse("2026-01-04T23:59:59Z"))).toBe(monday - 1);
});
test("Monday resets challenges but preserves consecutive days", () => {
  const plan = dailyPlan(
    pool,
    [run(-2), run(-1, "2"), run(0), run(0), run(0, "3"), run(1, "5")],
    monday,
  );
  expect(plan).toMatchObject({ streak: 3, weekly: 2, daily: 2, activeDays: 1 });
});
test("streak survives until the next missed day", () => {
  expect(dailyPlan(pool, [run(-1), run(-2)], monday).streak).toBe(2);
  expect(dailyPlan(pool, [run(-2)], monday).streak).toBe(0);
});
test("replays keep the best daily score, including zero", () => {
  const id = dailyPlan(pool, [], monday).bolt!.id;
  expect(dailyPlan(pool, [run(0, id, 0)], monday).best).toBe(0);
  expect(dailyPlan(pool, [run(-1, id, 100), run(0, id, 80), run(0, id, 40)], monday).best).toBe(80);
});
test("recommendations use recent interests, skipping played titles and the daily pick", () => {
  const { picks, bolt } = dailyPlan(pool, [run(0), run(-31, "7")], monday);
  expect(picks.length).toBeGreaterThan(0);
  expect(
    picks.every((q) => q.id !== "0" && q.id !== bolt?.id && q.arena_category === "Sports"),
  ).toBe(true);
});
test("WhatsApp contains the public challenge URL and safely encoded result", () => {
  const { text, whatsapp } = resultMessage("https://example.org", "abc", "F1 & Chess #2", 420, 3);
  expect(new URL(whatsapp).searchParams.get("text")).toBe(text);
  expect(text).toContain("420 points");
  expect(text).toContain("3-day streak");
  expect(text).toEndWith("https://example.org/arena/abc");
});
