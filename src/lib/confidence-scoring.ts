// Confidence Level scoring strategy.
//
// A Confidence Level answer always keeps the points produced by the standard
// question engine. This module calculates only the adjustment applied after
// that base score has been graded.
//
// The server-side `submit_answer_confidence` RPC mirrors these values. Keep the
// client preview and server persistence in sync.

export type ConfidenceLevel = "safe" | "confident";

/** Fixed adjustment applied on top of the normal question score. */
export interface ConfidenceScoringBand {
  minStreak: number;
  confidentCorrect: number;
  confidentWrong: number;
  safeCorrect: number;
  safeWrong: number;
}

/**
 * Confidence streak remains a progression indicator, but it does not change
 * the risk amount. Play Safe keeps the normal score. Confident adds 40 for a
 * correct answer and subtracts 40 from the normal score for a wrong answer.
 */
export const CONFIDENCE_SCORING_BANDS: ConfidenceScoringBand[] = [
  { minStreak: 0, confidentCorrect: 40, confidentWrong: -40, safeCorrect: 0, safeWrong: 0 },
];

/** Resolve the adjustment configuration. The amount is fixed for every streak. */
export function resolveConfidenceBand(_streak: number): ConfidenceScoringBand {
  return CONFIDENCE_SCORING_BANDS[0];
}

/**
 * Compute the confidence adjustment and next confidence streak.
 *
 * `points` is an adjustment, not the complete round score. The server adds it
 * to the standard game-engine points for the submitted answer.
 */
export function computeConfidenceScore(input: {
  streak: number;
  isCorrect: boolean;
  confidenceLevel: ConfidenceLevel;
}): { points: number; newStreak: number } {
  const band = resolveConfidenceBand(input.streak);

  if (input.isCorrect) {
    return {
      points: input.confidenceLevel === "confident" ? band.confidentCorrect : band.safeCorrect,
      newStreak: input.streak + 1,
    };
  }

  return {
    points: input.confidenceLevel === "confident" ? band.confidentWrong : band.safeWrong,
    newStreak: 0,
  };
}

export function confidenceLevelLabel(level: ConfidenceLevel): string {
  return level === "confident" ? "CONFIDENT" : "PLAY SAFE";
}

export function confidenceRiskLine(level: ConfidenceLevel): string {
  return level === "confident"
    ? "Correct adds 40; wrong subtracts 40 from the normal score"
    : "Keep the normal question score with no bonus or penalty";
}
