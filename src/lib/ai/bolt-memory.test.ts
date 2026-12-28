import { expect, test } from "bun:test";
import { balance, hour, idle, readMemory } from "./bolt-memory";
import { coachInput } from "./companion";
test("cooldown and rolling credits", () => {
  const now = 2 * hour;
  expect(balance([now - 3000], now).wait).toBe(7);
  const times = Array.from({ length: 12 }, (_, i) => now - i * 20000);
  expect(balance(times, now).left).toBe(0);
  expect(balance(times, now).wait).toBe(3380);
  expect(balance(times, now + 3380000).left).toBe(1);
});
test("memory expires, validates and caps feedback context", () => {
  const turns = Array(4).fill({ player: "More examples", bolt: "Okay" });
  const raw = JSON.stringify({ turns, style: "Simpler", time: 10 });
  expect(readMemory(raw, 100).style).toBe("Simpler");
  expect(readMemory(raw, idle + 10).turns).toHaveLength(0);
  expect(readMemory("bad", 1).style).toBe("Balanced");
  expect(
    coachInput.safeParse({
      mode: "chat",
      message: "why",
      topic: "test",
      history: [...turns, turns[0]],
    }).success,
  ).toBe(false);
});
