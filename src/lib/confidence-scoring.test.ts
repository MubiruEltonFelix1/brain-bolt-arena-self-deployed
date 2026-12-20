import { describe, expect, test } from "bun:test";

import {
  computeConfidenceScore,
  resolveConfidenceBand,
  type ConfidenceLevel,
} from "./confidence-scoring";

describe("confidence scoring bands", () => {
  test("streak 0-2 uses base band", () => {
    const band = resolveConfidenceBand(0);
    expect(band.confidentCorrect).toBe(100);
    expect(band.confidentWrong).toBe(-100);
    expect(band.safeCorrect).toBe(40);
    expect(band.safeWrong).toBe(0);
  });

  test("streak 2 uses base band", () => {
    const band = resolveConfidenceBand(2);
    expect(band.confidentCorrect).toBe(100);
  });

  test("streak 3 uses second band", () => {
    const band = resolveConfidenceBand(3);
    expect(band.confidentCorrect).toBe(150);
    expect(band.confidentWrong).toBe(-150);
    expect(band.safeCorrect).toBe(60);
  });

  test("streak 4 uses second band", () => {
    const band = resolveConfidenceBand(4);
    expect(band.confidentCorrect).toBe(150);
  });

  test("streak 5 uses third band", () => {
    const band = resolveConfidenceBand(5);
    expect(band.confidentCorrect).toBe(200);
    expect(band.confidentWrong).toBe(-200);
    expect(band.safeCorrect).toBe(80);
  });

  test("streak 7 uses third band", () => {
    const band = resolveConfidenceBand(7);
    expect(band.confidentCorrect).toBe(200);
  });

  test("streak 8 uses top band", () => {
    const band = resolveConfidenceBand(8);
    expect(band.confidentCorrect).toBe(250);
    expect(band.confidentWrong).toBe(-250);
    expect(band.safeCorrect).toBe(100);
  });

  test("streak 100 uses top band", () => {
    const band = resolveConfidenceBand(100);
    expect(band.confidentCorrect).toBe(250);
  });
});

describe("computeConfidenceScore", () => {
  const baseInput = (overrides: Partial<{
    streak: number;
    isCorrect: boolean;
    confidenceLevel: ConfidenceLevel;
  }> = {}) => ({
    streak: 0,
    isCorrect: true,
    confidenceLevel: "safe" as ConfidenceLevel,
    ...overrides,
  });

  test("correct safe answer at streak 0 awards +40", () => {
    const { points, newStreak } = computeConfidenceScore(
      baseInput({ streak: 0, isCorrect: true, confidenceLevel: "safe" }),
    );
    expect(points).toBe(40);
    expect(newStreak).toBe(1);
  });

  test("wrong safe answer at streak 0 awards 0 and resets streak", () => {
    const { points, newStreak } = computeConfidenceScore(
      baseInput({ streak: 5, isCorrect: false, confidenceLevel: "safe" }),
    );
    expect(points).toBe(0);
    expect(newStreak).toBe(0);
  });

  test("correct confident answer at streak 0 awards +100", () => {
    const { points, newStreak } = computeConfidenceScore(
      baseInput({ streak: 0, isCorrect: true, confidenceLevel: "confident" }),
    );
    expect(points).toBe(100);
    expect(newStreak).toBe(1);
  });

  test("wrong confident answer at streak 0 deducts -100 and resets streak", () => {
    const { points, newStreak } = computeConfidenceScore(
      baseInput({ streak: 0, isCorrect: false, confidenceLevel: "confident" }),
    );
    expect(points).toBe(-100);
    expect(newStreak).toBe(0);
  });

  test("correct confident at streak 3 awards +150", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 3, isCorrect: true, confidenceLevel: "confident" }),
    );
    expect(points).toBe(150);
  });

  test("wrong confident at streak 3 deducts -150", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 3, isCorrect: false, confidenceLevel: "confident" }),
    );
    expect(points).toBe(-150);
  });

  test("correct confident at streak 5 awards +200", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 5, isCorrect: true, confidenceLevel: "confident" }),
    );
    expect(points).toBe(200);
  });

  test("wrong confident at streak 5 deducts -200", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 5, isCorrect: false, confidenceLevel: "confident" }),
    );
    expect(points).toBe(-200);
  });

  test("correct confident at streak 8 awards +250", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: true, confidenceLevel: "confident" }),
    );
    expect(points).toBe(250);
  });

  test("wrong confident at streak 8 deducts -250", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: false, confidenceLevel: "confident" }),
    );
    expect(points).toBe(-250);
  });

  test("correct safe at streak 8 awards +100", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: true, confidenceLevel: "safe" }),
    );
    expect(points).toBe(100);
  });

  test("wrong safe at streak 8 awards 0", () => {
    const { points } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: false, confidenceLevel: "safe" }),
    );
    expect(points).toBe(0);
  });

  test("correct answer increments streak from pre-answer value", () => {
    const { newStreak } = computeConfidenceScore(
      baseInput({ streak: 3, isCorrect: true, confidenceLevel: "safe" }),
    );
    expect(newStreak).toBe(4);
  });

  test("wrong answer resets streak regardless of level", () => {
    const { newStreak: safeReset } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: false, confidenceLevel: "safe" }),
    );
    const { newStreak: confidentReset } = computeConfidenceScore(
      baseInput({ streak: 8, isCorrect: false, confidenceLevel: "confident" }),
    );
    expect(safeReset).toBe(0);
    expect(confidentReset).toBe(0);
  });

  test("scoring uses pre-answer streak, not post-answer", () => {
    // Streak 3 uses the 3-4 band (+150 confident correct), not the 5-7 band.
    const { points } = computeConfidenceScore(
      baseInput({ streak: 3, isCorrect: true, confidenceLevel: "confident" }),
    );
    expect(points).toBe(150); // band for streak 3-4, not 5-7 which would be +200
  });
});
