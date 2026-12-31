import { expect, test } from "bun:test";
import { autoOnStart, nextPresentation, shouldReveal } from "./live-progression";
test("saved flags do not start a host timer", () => {
  for (const c of [
    undefined,
    null,
    {},
    { auto: true },
    { explicitAuto: true },
    { auto: true, explicitAuto: "true" },
  ])
    expect(autoOnStart(c, false)).toBe(false);
  const opted = { auto: true, explicitAuto: true };
  expect(autoOnStart(opted, true)).toBe(false);
  expect(autoOnStart(opted, false)).toBe(true);
});
test("one host command per transition, including after standings", () => {
  expect(nextPresentation(true, false, "mcq")).toBe("board");
  expect(nextPresentation(true, true, "mcq")).toBe("next");
  expect(nextPresentation(true, false, "feedback")).toBe("next");
  expect(nextPresentation(false, false, "ordering")).toBe("next");
});
test("expired rounds reveal after connection recovery and hold once revealed", () => {
  const round = {
    online: false,
    paused: false,
    reading: false,
    revealed: false,
    expired: true,
    players: 100,
    answered: 90,
  };
  expect(shouldReveal(round)).toBe(false);
  const back = { ...round, online: true };
  expect(shouldReveal(back)).toBe(true);
  expect(shouldReveal({ ...back, revealed: true })).toBe(false);
  expect(shouldReveal({ ...back, paused: true })).toBe(false);
  expect(shouldReveal({ ...back, expired: false })).toBe(false);
  expect(shouldReveal({ ...back, expired: false, answered: 100 })).toBe(true);
});
