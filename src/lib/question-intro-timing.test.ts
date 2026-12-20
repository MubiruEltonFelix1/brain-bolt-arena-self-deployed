import { describe, expect, test } from "bun:test";
import { INTRO_DURATION_MS } from "@/lib/question-registry";
import { getQuestionIntroTiming } from "@/lib/question-intro-timing";

const START_MS = Date.parse("2026-12-20T12:00:00.000Z");
const startedAtIso = new Date(START_MS).toISOString();

function timing(nowMs: number) {
  return getQuestionIntroTiming({
    startedAtIso,
    nowMs,
    timeLimitMs: 20_000,
    hasQuestion: true,
    revealed: false,
  });
}

describe("getQuestionIntroTiming", () => {
  test("uses the four-second server-timeline transition", () => {
    const value = timing(START_MS);

    expect(INTRO_DURATION_MS).toBe(4_000);
    expect(value.questionStartTimeMs).toBe(START_MS + 4_000);
    expect(value.introRemainingMs).toBe(4_000);
    expect(value.introCountdown).toBe(4);
    expect(value.inIntro).toBe(true);
  });

  test("starts the question timer only after the transition has completed", () => {
    const value = timing(START_MS + 4_000);

    expect(value.inIntro).toBe(false);
    expect(value.questionElapsedMs).toBe(0);
    expect(value.questionRemainingMs).toBe(20_000);
  });
});
