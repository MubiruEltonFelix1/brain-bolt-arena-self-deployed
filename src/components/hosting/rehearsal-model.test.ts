import { test, expect } from "bun:test";
import { finishRound, quality, roster, simulate, type Slide } from "./rehearsal-model";
const slide = (question_type: string) =>
  ({
    question_type,
    options: ["A", "B", "C"],
    correct_index: 1,
    correct_number: 42,
    correct_lat: 1,
    correct_lng: 32,
    max_distance_km: 50,
    accepted_answers: ["Hello"],
    point_value: 1000,
  }) as Slide;
for (const kind of [
  "mcq",
  "image_mcq",
  "true_false",
  "number",
  "audio",
  "image_reveal",
  "map_pin",
  "type",
  "ordering",
  "feedback",
]) {
  test("rehearsal scoring and retry isolation for " + kind, () => {
    const q = slide(kind),
      seats = roster(100);
    const answers = seats.map((_, i) => simulate(q, i, 0, 20000, false));
    const result = finishRound(q, seats, answers, 20000);
    expect(result.length).toBe(100);
    expect(quality(q, answers[0])).toBe(kind === "feedback" ? 0 : 1);
    expect(result[0].score > 0).toBe(kind !== "feedback");
    expect(seats.every((s) => s.score === 0)).toBe(true);
    expect(finishRound(q, seats, answers, 20000)).toEqual(result);
  });
}
test("confidence risk and text normalization", () => {
  const q = slide("type");
  expect(quality(q, { text: " HELLO ", ms: 100 })).toBe(1);
  expect(
    finishRound(q, roster(1), [{ text: "wrong", ms: 100, confidence: "confident" }], 20000)[0]
      .score,
  ).toBe(-40);
});
