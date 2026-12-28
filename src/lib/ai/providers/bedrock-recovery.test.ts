import { expect, test } from "bun:test";
import { BedrockRecovery } from "./bedrock-recovery.server";
import type { AiProvider } from "../types";
const prompt = { system: "test", user: "hello" };
const output = { text: "ok", inputTokens: 2, outputTokens: 1, latencyMs: 5 };
function setup(name: string, modelId = "us.deepseek.r1-v1:0") {
  const cause = Object.assign(new Error("private"), { name });
  const primary: AiProvider = {
    name: "R1",
    modelId,
    pricing: { inputPerMTok: 1, outputPerMTok: 1 },
    async generate() {
      throw new Error("provider_unavailable", { cause });
    },
  };
  const backup: AiProvider = {
    ...primary,
    modelId: "deepseek.v3.2",
    async generate(input) {
      expect(input).toEqual(prompt);
      return output;
    },
  };
  return new BedrockRecovery(primary, backup);
}
test("missing R1 retries the same prompt on V3.2 and attributes usage", async () => {
  const provider = setup("ResourceNotFoundException");
  expect(await provider.generate(prompt)).toEqual(output);
  expect(provider.modelId).toBe("deepseek.v3.2");
});
test("other errors and custom model IDs do not trigger recovery", async () => {
  for (const name of [
    "AccessDeniedException",
    "TimeoutError",
    "ThrottlingException",
    "ValidationException",
  ])
    await expect(setup(name).generate(prompt)).rejects.toThrow();
  await expect(setup("ResourceNotFoundException", "custom").generate(prompt)).rejects.toThrow();
});
