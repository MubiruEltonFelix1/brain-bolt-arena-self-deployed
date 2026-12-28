import type { AiPrompt, AiProvider } from "../types";
import { failureStage } from "./bedrock-config.server";
import { BedrockDeepSeekV3Provider } from "./bedrock-deepseek-v3.server";

// Request-scoped, like BrainBoltAiService. Keep the final model visible to usage accounting.
export class BedrockRecovery implements AiProvider {
  constructor(
    private current: AiProvider,
    private backup: AiProvider = new BedrockDeepSeekV3Provider(),
  ) {}
  get modelId() {
    return this.current.modelId;
  }
  get name() {
    return this.current.name;
  }
  get pricing() {
    return this.current.pricing;
  }
  async generate(prompt: AiPrompt) {
    try {
      return await this.current.generate(prompt);
    } catch (error) {
      if (
        this.current.modelId !== "us.deepseek.r1-v1:0" ||
        failureStage(error) !== "generation_model"
      )
        throw error;
      this.current = this.backup;
      console.warn("[ai] R1 not found, retrying with Bedrock Converse", { model: this.modelId });
      return this.current.generate(prompt);
    }
  }
}
