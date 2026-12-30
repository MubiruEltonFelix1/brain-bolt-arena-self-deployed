export type Reply = { key: string; label: string; count: number; correct?: boolean };

// Use the recorded verdict. Normalizing for display must never regrade a submission.
export function groupResponses(
  rows: { text_submission: string | null; is_correct?: boolean | null }[],
): Reply[] {
  const groups = new Map<string, Reply>();
  for (const row of rows) {
    const label = row.text_submission?.trim();
    if (!label) continue;
    const key = String(row.is_correct === true) + ":" + label.toLowerCase().replace(/\s+/g, " ");
    const prior = groups.get(key);
    if (prior) prior.count++;
    else groups.set(key, { key, label, count: 1, correct: row.is_correct === true });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}
