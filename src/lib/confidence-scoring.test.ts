import { describe, expect, test } from "bun:test";
import {
  computeConfidenceScore,
  resolveConfidenceBand,
  type ConfidenceLevel,
} from "./confidence-scoring";
describe("confidence scoring adjustment", () => {
  test("uses a fixed adjustment at every streak", () => {
    for (const streak of [0, 3, 5, 8, 100]) {
      const band = resolveConfidenceBand(streak);
      expect(band.confidentCorrect).toBe(40);
      expect(band.confidentWrong).toBe(-40);
      expect(band.safeCorrect).toBe(0);
      expect(band.safeWrong).toBe(0);
    }
  });
  const input = (
    overrides: Partial<{
      streak: number;
      isCorrect: boolean;
      confidenceLevel: ConfidenceLevel;
    }> = {},
  ) => ({
    streak: 0,
    isCorrect: true,
    confidenceLevel: "safe" as ConfidenceLevel,
    ...overrides,
  });
  test("Play Safe keeps the normal score without an adjustment", () => {
    expect(computeConfidenceScore(input({ isCorrect: true, confidenceLevel: "safe" })).points).toBe(
      0,
    );
    expect(
      computeConfidenceScore(input({ isCorrect: false, confidenceLevel: "safe" })).points,
    ).toBe(0);
  });
  test("Confident adds 40 when correct and subtracts 40 when wrong", () => {
    expect(
      computeConfidenceScore(input({ isCorrect: true, confidenceLevel: "confident" })).points,
    ).toBe(40);
    expect(
      computeConfidenceScore(input({ isCorrect: false, confidenceLevel: "confident" })).points,
    ).toBe(-40);
  });
  test("a correct answer increments the confidence streak", () => {
    expect(computeConfidenceScore(input({ streak: 8, isCorrect: true })).newStreak).toBe(9);
  });
  test("a wrong answer resets the confidence streak", () => {
    expect(computeConfidenceScore(input({ streak: 8, isCorrect: false })).newStreak).toBe(0);
  });
});
