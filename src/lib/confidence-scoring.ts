// Confidence Level scoring strategy.
//
// Central, configurable scoring for the Confidence Level game mode. All values
// live here so the client can show the same points the server will award, and
// so future host controls can tune one table instead of hunting literals.
//
// The server-side `submit_answer_confidence` RPC replicates this exact table.
// Both must stay in sync — the module is the source of truth for display, the
// RPC is the source of truth for persistence.

export type ConfidenceLevel = "safe" | "confident";

/** One scoring band, keyed by the inclusive lower bound of a confidence streak. */
export interface ConfidenceScoringBand {
  /** Streak >= this value uses this band (first matching band wins, descending). */
  minStreak: number;
  /** Points awarded for a correct Confident answer. */
  confidentCorrect: number;
  /** Points deducted (negative) for a wrong Confident answer. */
  confidentWrong: number;
  /** Points awarded for a correct Play Safe answer. */
  safeCorrect: number;
  /** Points awarded for a wrong Play Safe answer (always 0). */
  safeWrong: number;
}

/**
 * Scoring bands, lowest streak first. The resolver walks from highest
 * `minStreak` down, so a streak of 8+ hits the top band, 5-7 the next, etc.
 *
 * Agreed product config (illustrative, ready for future host controls):
 *
 *   Streak 0-2:  Confident ±100 / Safe +40 / Safe-wrong 0
 *   Streak 3-4:  Confident ±150 / Safe +60 / Safe-wrong 0
 *   Streak 5-7:  Confident ±200 / Safe +80 / Safe-wrong 0
 *   Streak 8+:   Confident ±250 / Safe +100 / Safe-wrong 0
 */
export const CONFIDENCE_SCORING_BANDS: ConfidenceScoringBand[] = [
  { minStreak: 0, confidentCorrect: 100, confidentWrong: -100, safeCorrect: 40, safeWrong: 0 },
  { minStreak: 3, confidentCorrect: 150, confidentWrong: -150, safeCorrect: 60, safeWrong: 0 },
  { minStreak: 5, confidentCorrect: 200, confidentWrong: -200, safeCorrect: 80, safeWrong: 0 },
  { minStreak: 8, confidentCorrect: 250, confidentWrong: -250, safeCorrect: 100, safeWrong: 0 },
];

/** Resolve the band that applies to a given pre-answer confidence streak. */
export function resolveConfidenceBand(streak: number): ConfidenceScoringBand {
  for (let i = CONFIDENCE_SCORING_BANDS.length - 1; i >= 0; i--) {
    if (streak >= CONFIDENCE_SCORING_BANDS[i].minStreak) {
      return CONFIDENCE_SCORING_BANDS[i];
    }
  }
  // Fallback — should never happen because band 0 always matches.
  return CONFIDENCE_SCORING_BANDS[0];
}

/**
 * Compute the points and next confidence streak for a submitted answer.
 *
 * Returns `{ points, newStreak }`. `points` may be negative (Confident wrong).
 * The caller (server) is responsible for clamping score if a constraint
 * requires it; this module is pure and returns the raw calculation.
 */
export function computeConfidenceScore(input: {
  streak: number; // confidence streak BEFORE this answer
  isCorrect: boolean;
  confidenceLevel: ConfidenceLevel;
}): { points: number; newStreak: number } {
  const band = resolveConfidenceBand(input.streak);

  let points: number;
  let newStreak: number;

  if (input.isCorrect) {
    points = input.confidenceLevel === "confident" ? band.confidentCorrect : band.safeCorrect;
    newStreak = input.streak + 1;
  } else {
    points = input.confidenceLevel === "confident" ? band.confidentWrong : band.safeWrong;
    newStreak = 0;
  }

  return { points, newStreak };
}

/** Human-readable label for a confidence level. */
export function confidenceLevelLabel(level: ConfidenceLevel): string {
  return level === "confident" ? "CONFIDENT" : "PLAY SAFE";
}

/** Short description of what happens on a wrong answer for each level. */
export function confidenceRiskLine(level: ConfidenceLevel): string {
  return level === "confident"
    ? "Wrong answer deducts points and resets your streak"
    : "Wrong answer earns 0 and resets your streak";
}
