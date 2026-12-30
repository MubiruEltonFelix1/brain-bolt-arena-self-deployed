import { expect, test } from "bun:test";
import { settings, base, csvCell, boardDue, summarize, type Report } from "./model";
import { getQuestionIntroTiming } from "@/lib/question-intro-timing";
test("Settings validate saved values without changing unrelated settings", () => {
  expect(settings({ reading: 33, view: "unknown", theme: "invalid", ticks: "false" })).toEqual(
    base,
  );
  expect(settings({ reading: 8, view: "presenter", theme: "earth", auto: true })).toMatchObject({
    reading: 8,
    view: "presenter",
    theme: "earth",
    auto: true,
  });
});
test("Reading time uses the shared clock and leaves answer time intact", () => {
  const t = getQuestionIntroTiming({
    startedAtIso: new Date(10000).toISOString(),
    nowMs: 16000,
    readingSeconds: 8,
    timeLimitMs: 20000,
    hasQuestion: true,
    revealed: false,
  });
  expect(t.introCountdown).toBe(2);
  expect(t.questionRemainingMs).toBe(20000);
});
test("Every third includes the final, while manual never forces the board", () => {
  expect([0, 1, 2, 3].map((i) => boardDue("3", i, i === 3))).toEqual([false, false, true, true]);
  expect(boardDue("0", 1, true)).toBe(false);
});
test("Report preserves ties, missing replies, skips and ungraded feedback", () => {
  const data: Report = {
    title: "Test",
    snapshot: true,
    teams: [{ id: "a", name: "Team" }],
    players: ["A", "B", "C"].map((id, i) => ({
      id,
      joined_at: "2026-10-01T00:00:00Z",
      score: i === 2 ? 0 : 3,
      team: "a",
      avatar_id: null,
      nickname: id,
    })),
    questions: ["feedback", "mcq", "mcq"].map((kind, i) => ({
      id: String(i),
      text: "Q" + i,
      kind,
      options: ["Kampala"],
    })),
    answers: ["0", "1", "2"].map((q) => ({
      p: "A",
      q,
      ok: q === "2",
      ms: 3000,
      choice: 0,
      points: 3,
      text: null,
      value: null,
    })),
  };
  const r = summarize({ skipped_question_ids: ["1"], question_order: ["2", "1", "0"] }, data);
  expect(r.players.map((p) => p.rank)).toEqual([1, 1, 3]);
  expect(r.players.find((p) => p.id === "A")?.accuracy).toBe("100%");
  expect(r.players[2].accuracy).toBe("—");
  expect(r.questions[0].label).toBe("Q2");
  expect(r.teams[0].score).toBe(6);
  expect(r.response(data.answers[1])).toBe("Kampala");
});
test("Exports escape quotes and protect against formula execution", () => {
  expect(csvCell('=A1"')).toBe('"\'=A1"""');
});
