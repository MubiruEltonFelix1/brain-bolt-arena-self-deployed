// Default quiz for the next matchday: the first quiz in the league's schedule
// that has not been played in a completed game yet. When every scheduled quiz
// has been played, start the schedule over. Quizzes the host can no longer
// use (archived or missing) are skipped.

export type ScheduledQuiz = { quiz_id: string; position: number };

export function pickNextMatchdayQuiz(
  schedule: readonly ScheduledQuiz[],
  playedQuizIds: Iterable<string>,
  availableQuizIds?: ReadonlySet<string>,
): string | null {
  const ordered = [...schedule]
    .filter((s) => !availableQuizIds || availableQuizIds.has(s.quiz_id))
    .sort((a, b) => a.position - b.position);
  if (ordered.length === 0) return null;
  const played = new Set(playedQuizIds);
  return (ordered.find((s) => !played.has(s.quiz_id)) ?? ordered[0]).quiz_id;
}
