import { expect, test } from "bun:test";
import { BrainBoltAiService } from "../service.server";
import { bedrockRegion, failureStage } from "./bedrock-config.server";

test("prefer explicit Bedrock region and support AWS defaults", () => {
  expect(bedrockRegion({ BRAINBOLT_BEDROCK_REGION: " us-west-2 ", AWS_REGION: "us-east-1" })).toBe(
    "us-west-2",
  );
  expect(bedrockRegion({ AWS_DEFAULT_REGION: "us-east-1" })).toBe("us-east-1");
  expect(() => bedrockRegion({})).toThrow("Missing Bedrock region");
});

test("only classify known errors without returning SDK messages", () => {
  const cause = Object.assign(new Error("private details"), { name: "AccessDeniedException" });
  expect(failureStage(new Error("provider_unavailable", { cause }))).toBe("generation_access");
  expect(failureStage(new Error("private details"))).toBe("generation");
});

test("select matching DeepSeek model and adapter when one setting is omitted", () => {
  const provider = process.env.BRAINBOLT_AI_PROVIDER;
  const model = process.env.BRAINBOLT_AI_MODEL;
  try {
    delete process.env.BRAINBOLT_AI_MODEL;
    delete process.env.BRAINBOLT_AI_PROVIDER;
    expect(new BrainBoltAiService()["provider"].modelId).toBe("us.deepseek.r1-v1:0");
    process.env.BRAINBOLT_AI_PROVIDER = "bedrock-deepseek-v3";
    expect(new BrainBoltAiService()["provider"].modelId).toBe("deepseek.v3.2");
    delete process.env.BRAINBOLT_AI_PROVIDER;
    process.env.BRAINBOLT_AI_MODEL = "deepseek.v3.2";
    expect(new BrainBoltAiService()["provider"].name).toBe("bedrock-deepseek-v3");
  } finally {
    if (provider === undefined) delete process.env.BRAINBOLT_AI_PROVIDER;
    else process.env.BRAINBOLT_AI_PROVIDER = provider;
    if (model === undefined) delete process.env.BRAINBOLT_AI_MODEL;
    else process.env.BRAINBOLT_AI_MODEL = model;
  }
});
