import { describe, expect, test } from "bun:test";
import { pickNextMatchdayQuiz } from "@/lib/leagues/matchday";

const schedule = [
  { quiz_id: "c", position: 2 },
  { quiz_id: "a", position: 0 },
  { quiz_id: "b", position: 1 },
];

describe("pickNextMatchdayQuiz", () => {
  test("starts with the first scheduled quiz", () => {
    expect(pickNextMatchdayQuiz(schedule, [])).toBe("a");
  });

  test("skips quizzes already played", () => {
    expect(pickNextMatchdayQuiz(schedule, ["a"])).toBe("b");
    expect(pickNextMatchdayQuiz(schedule, ["a", "b"])).toBe("c");
  });

  test("starts over once everything has been played", () => {
    expect(pickNextMatchdayQuiz(schedule, ["a", "b", "c"])).toBe("a");
  });

  test("skips quizzes the host can no longer use", () => {
    expect(pickNextMatchdayQuiz(schedule, [], new Set(["b", "c"]))).toBe("b");
  });

  test("returns null without a usable schedule", () => {
    expect(pickNextMatchdayQuiz([], [])).toBeNull();
    expect(pickNextMatchdayQuiz(schedule, [], new Set())).toBeNull();
  });
});
