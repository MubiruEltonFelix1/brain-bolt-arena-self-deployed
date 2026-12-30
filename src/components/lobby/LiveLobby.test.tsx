import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { crowdGrid } from "@/lib/lobby-layout";
import { LiveLobby } from "./LiveLobby";
import { LiveBoard } from "./LiveBoard";
function lobby(n: number) {
  const noop = () => {};
  return renderToStaticMarkup(
    <LiveLobby
      players={Array.from({ length: n }, (_, i) => ({
        id: String(i),
        nickname: "Player " + i,
        avatarId: "crew1-304",
      }))}
      code="482619"
      title="Premier League 2026"
      joinUrl="https://brainbolt.app/join/482619"
      copied={false}
      copy={noop}
      expanded={false}
      expand={noop}
      start={noop}
      busy={false}
      fullscreen={false}
      toggleFullscreen={noop}
      shortcuts={noop}
      reactions={{}}
      feed={[]}
    />,
  );
}
test("empty and small rooms keep joining controls on the stage", () => {
  expect(lobby(0)).toContain("Waiting for players");
  const room = lobby(8);
  expect(room).toContain("482 619");
  expect(room).toContain("https://brainbolt.app/join/482619");
  expect(room.match(/<canvas/g)).toHaveLength(1);
  expect(room.match(/class="d-seat"/g)).toHaveLength(8);
});
test("large rosters preserve the total and bound the portrait budget", () => {
  for (const n of [100, 150, 251, 1000]) {
    const room = lobby(n);
    expect(room).toContain(n + " players");
    expect(room).not.toContain("<canvas");
    expect(room.match(/class="d-seat"/g)).toHaveLength(Math.min(n, 150));
  }
  expect(crowdGrid(100, 1310, 402).rows).toBe(5);
  expect(crowdGrid(151, 360, 406).capacity).toBe(40);
  expect(crowdGrid(100, 844, 125).capacity).toBe(24);
});
test("leaderboard uses authoritative tied ranks rather than row numbers", () => {
  const html = renderToStaticMarkup(
    <LiveBoard
      participants={["Ali", "Sam"].map((id) => ({
        id,
        nickname: id,
        rank: 1,
        avatar_id: null,
        score: 200,
      }))}
      prevRanks={new Map([["Sam", 3]])}
      busy={false}
      onNext={() => {}}
      isLast={false}
    />,
  );
  expect(html.match(/>01</g)).toHaveLength(2);
  expect(html).toContain("▲2");
});
