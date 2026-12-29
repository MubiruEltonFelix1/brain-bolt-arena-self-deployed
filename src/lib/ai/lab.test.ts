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
test("auto budgets reasoning for both GPT models, with explicit limits preserved", async () => {
  for (const model of ["oss20", "oss120", "lite"] as const) {
    const limit = model === "lite" ? 512 : 2048;
    expect(reserve(model, "auto")).toBe(price(model, 8192, limit));
    expect(reserve(model, 256)).toBe(price(model, 8192, 256));
    let sent = 0;
    const result = await infer({ ...run, limit: "auto" }, model, {
      send: async (cmd: { input: { inferenceConfig: { maxTokens: number } } }) => {
        sent = cmd.input.inferenceConfig.maxTokens;
        return {
          stopReason: "max_tokens",
          usage: { inputTokens: 99, outputTokens: limit },
          output: { message: { content: [{ reasoningContent: { text: "private" } }] } },
        };
      },
    } as unknown as BedrockRuntimeClient);
    expect(sent).toBe(limit);
    expect(result).toMatchObject({
      text: "",
      grade: "No final text",
      outcome: "Truncated",
      cost: price(model, 99, limit),
    });
  }
});
test("quiz grading distinguishes fenced JSON, malformed syntax and bad choices", () => {
  const quiz = { ...run, task: "quiz" as const, prompt: tasks.quiz[1] };
  const valid = JSON.stringify({
    question: "Capital of Uganda?",
    choices: ["Kampala", "Jinja", "Gulu", "Arua"],
    correct: 0,
    explanation: "Kampala is the capital.",
  });
  expect(grade(quiz, valid)).toBe("Valid format");
  expect(grade(quiz, "\x60\x60\x60json\n" + valid + "\n\x60\x60\x60")).toBe(
    "Valid JSON in Markdown",
  );
  expect(grade(quiz, valid.replace("Jinja", "Kampala"))).toBe("Invalid format");
  expect(grade(quiz, valid + " extra")).toBe("Invalid JSON");
});
