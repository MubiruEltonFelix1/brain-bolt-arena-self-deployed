import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { getQuestionIntroTiming } from "@/lib/question-intro-timing";
import { IslandPodium, IslandLaunch } from "./IslandFinale";

function podium(...ranks: number[]) {
  const players = ranks.map((rank, i) => ({
    id: String(i),
    rank,
    nickname: "Player" + i,
    avatarId: "crew1-000",
    score: 100 - rank,
  }));
  return renderToStaticMarkup(<IslandPodium players={players} myId="0" />);
}
test("center the champion only for three distinct places", () => {
  expect(podium(1, 2, 3, 4).match(/data-rank="\d"/g)).toEqual([
    'data-rank="2"',
    'data-rank="1"',
    'data-rank="3"',
  ]);
  expect(podium(1)).toContain(">You<");
  expect(podium()).toBe("");
});
test("preserve ties including extra finishers", () => {
  const html = podium(1, 1, 3, 3, 5);
  expect(html).toContain("Co-champions");
  expect(html).toContain("Player3");
  expect(html).not.toContain("#2");
  expect(html).not.toContain("Player4");
});
test("countdown uses the intro window and preserves answer time", () => {
  const timing = (ms: number) =>
    getQuestionIntroTiming({
      startedAtIso: new Date(10000).toISOString(),
      nowMs: 10000 + ms,
      timeLimitMs: 20000,
      hasQuestion: true,
      revealed: false,
    });
  for (const [ms, cue] of [
    [0, "Ready"],
    [1000, "3"],
    [2000, "2"],
    [3000, "1"],
    [3750, "GO"],
  ] as const) {
    const t = timing(ms);
    expect(
      renderToStaticMarkup(
        <IslandLaunch
          seconds={t.introCountdown}
          go={t.showIntroGo}
          progress={t.introProgress}
          label="Quiz"
          description="Answer"
        />,
      ),
    ).toContain(">" + cue + "<");
  }
  expect(timing(4000).inIntro).toBe(false);
  expect(timing(4000).questionRemainingMs).toBe(20000);
});
