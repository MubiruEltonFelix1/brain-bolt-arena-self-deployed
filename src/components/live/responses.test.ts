import { expect, test } from "bun:test";
import { groupResponses } from "./responses";
test("response wall respects scoring for aliases and similar spellings", () => {
  const groups = groupResponses([
    { text_submission: " Kampala ", is_correct: true },
    { text_submission: "KAMPALA", is_correct: true },
    { text_submission: "K'la", is_correct: true },
    { text_submission: "Kampala!", is_correct: false },
  ]);
  expect(groups[0].count).toBe(2);
  expect(groups.filter((x) => x.correct).reduce((sum, x) => sum + x.count, 0)).toBe(3);
});
test("feedback keeps all distinct comments including punctuation", () => {
  const groups = groupResponses([
    ...Array.from({ length: 150 }, (_, i) => ({ text_submission: String(i) })),
    { text_submission: "?" },
    { text_submission: "!" },
    { text_submission: null },
    { text_submission: "  " },
  ]);
  expect(groups).toHaveLength(152);
});
