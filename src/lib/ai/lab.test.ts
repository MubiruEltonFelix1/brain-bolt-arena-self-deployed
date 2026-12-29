import { expect, test } from "bun:test";
import type { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { request, grade, price, reserve, tasks, type Run } from "./lab";
import { infer } from "./lab.server";
const run: Run = {
  action: "run",
  batch: crypto.randomUUID(),
  task: "logic",
  prompt: tasks.logic[1],
  limit: 512,
  selection: ["lite"],
  revision: 0,
};
const mock = (send: () => unknown) => ({ send }) as unknown as BedrockRuntimeClient;
test("restricts requests and spend", () => {
  expect(request.safeParse(run).success).toBe(true);
  for (const fields of [
    { selection: ["bad"] },
    { selection: ["lite", "lite"] },
    { limit: 4096 },
    { prompt: "é".repeat(2001) },
  ])
    expect(request.safeParse({ ...run, ...fields }).success).toBe(false);
  expect(
    request.safeParse({
      action: "settings",
      revision: 0,
      cap: 25000001,
      disabled: [],
      profiles: {},
    }).success,
  ).toBe(false);
  expect(price("lite", 100, 55)).toBe(20);
  expect(reserve("lite", 512)).toBe(615);
});
test("grade only known tasks and prompts", () => {
  expect(grade(run, "7")).toBe("Exact match");
  expect(grade({ ...run, prompt: "How many?" }, "7")).toBe("Manual review");
  expect(grade({ ...run, task: "quiz", prompt: tasks.quiz[1] }, "{}")).toBe("Invalid format");
});
test("charges for reported usage and hides reasoning", async () => {
  const result = await infer(
    run,
    "lite",
    mock(() => ({
      output: { message: { content: [{ reasoningContent: { text: "hidden" } }, { text: "7" }] } },
      usage: { inputTokens: 100, outputTokens: 55 },
      stopReason: "end_turn",
    })),
  );
  expect(result).toMatchObject({ text: "7", cost: 20, grade: "Exact match" });
});
test("unconfirmed usage stays reserved", async () => {
  expect(
    (
      await infer(
        run,
        "lite",
        mock(() => ({})),
      )
    ).cost,
  ).toBeNull();
  for (const name of ["AbortError", "AccessDeniedException"]) {
    const result = await infer(
      run,
      "lite",
      mock(() => {
        throw Object.assign(new Error("sensitive"), { name });
      }),
    );
    expect(result.cost).toBe(name === "AbortError" ? null : 0);
    expect(JSON.stringify(result)).not.toContain("sensitive");
  }
});
