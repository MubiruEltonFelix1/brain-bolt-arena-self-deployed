import { expect, test } from "bun:test";
import { suggestions, scenes } from "./bolt-actions";
import { coachInput } from "./companion";
test("Bolt changes actions with the stage of play", () => {
  expect(suggestions("warmup", "start")[0][1]).toContain("without revealing");
  expect(scenes.correct[2]).not.toBe(scenes.missed[2]);
  expect(suggestions("review", "wrong")[0][0]).toBe("Break it down");
  expect(suggestions("review", "right")[0][0]).toBe("Go deeper");
  expect(suggestions("arena", "reply")[1][0]).toBe("Give an example");
});
test("context prompts fit the existing authenticated chat contract", () => {
  for (const scene of Object.keys(scenes) as (keyof typeof scenes)[])
    for (const state of ["start", "wrong", "right", "reply"] as const)
      for (const [, message] of suggestions(scene, state))
        expect(coachInput.safeParse({ mode: "chat", topic: "Geography", message }).success).toBe(
          true,
        );
});
