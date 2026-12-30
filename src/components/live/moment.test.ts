import { expect, test } from "bun:test";
import { headline, pressure, verifiedSplit } from "./moment";
const rows = ["Ivy", "Dan", "Jo"].map((nickname, i) => ({
  nickname,
  id: nickname,
  avatar_id: null,
  score: 900 - i * 40,
  rank: i + 1,
}));
test("urgency follows remaining time and clears on pause, reveal or added time", () => {
  expect([14, 10, 5, 2, 0].map((n) => pressure(n, true))).toEqual([
    undefined,
    "pulse",
    "warn",
    "last",
    "expired",
  ]);
  expect(pressure(1, false)).toBeUndefined();
});
test("only matching server totals get a speed breakdown", () => {
  expect(verifiedSplit(850, 6000, 20000, 1000, 1)?.speedBonus).toBe(350);
  expect(verifiedSplit(935, 6000, 20000, 1000, 2)?.streakBonus).toBe(85);
  expect(verifiedSplit(850, undefined, 20000, 1000, 1)).toBeNull();
  expect(verifiedSplit(700, 6000, 20000, 1000, 1)).toBeNull();
});
test("headlines use previous ranks and handle tied scores, first rounds and empty rooms", () => {
  expect(headline([], new Map())).toBeNull();
  expect(headline(rows, new Map())?.title).toBe("Close race");
  expect(
    headline(
      rows,
      new Map([
        ["Ivy", 2],
        ["Jo", 8],
      ]),
    )?.title,
  ).toBe("New leader");
  expect(headline(rows, new Map([["Jo", 8]]))?.text).toContain("Jo moves up 5");
  expect(
    headline(
      rows.map((r) => ({ ...r, score: 600 })),
      new Map(),
    )?.title,
  ).toBe("Level on points");
});
