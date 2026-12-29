import { BedrockClient, GetFoundationModelAvailabilityCommand } from "@aws-sdk/client-bedrock";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  keys,
  models,
  grade,
  price,
  reserve,
  outputLimit,
  isGpt,
  type Model,
  type Run,
  type Result,
  type Reply,
  type RequestData,
  type Status,
} from "./lab";

const config = { region: "us-east-1", maxAttempts: 1 };
const runtime = new BedrockRuntimeClient(config);
const catalog = new BedrockClient(config);
async function availability(model: Model) {
  try {
    const r = await catalog.send(
      new GetFoundationModelAvailabilityCommand({ modelId: models[model][1].replace(/^us\./, "") }),
      { abortSignal: AbortSignal.timeout(6000) },
    );
    if (r.authorizationStatus === "NOT_AUTHORIZED") return "Unauthorized";
    if (r.regionAvailability === "NOT_AVAILABLE") return "Outside region";
    if (r.entitlementAvailability === "NOT_AVAILABLE") return "No entitlement";
    if (r.agreementAvailability?.status === "NOT_AVAILABLE") return "Agreement required";
    return r.authorizationStatus === "AUTHORIZED" &&
      r.regionAvailability === "AVAILABLE" &&
      r.entitlementAvailability === "AVAILABLE" &&
      r.agreementAvailability?.status === "AVAILABLE"
      ? "Available"
      : "Unknown";
  } catch {
    return "Unknown";
  }
}
export async function infer(run: Run, model: Model, client = runtime): Promise<Result> {
  const start = Date.now();
  const base = { model, cost: null, grade: "—", text: "" };
  try {
    const r = await client.send(
      new ConverseCommand({
        modelId: models[model][1],
        messages: [{ role: "user", content: [{ text: run.prompt }] }],
        inferenceConfig: { maxTokens: outputLimit(model, run.limit) },
        ...(isGpt(model)
          ? {
              system: [
                {
                  text: "Reasoning: low\nKeep deliberation brief. Give only the requested final answer.",
                },
              ],
            }
          : {}),
        ...(model === "deepseek"
          ? { additionalModelRequestFields: { reasoning_effort: "none" } }
          : {}),
      }),
      { abortSignal: AbortSignal.timeout(20000) },
    );
    const text =
      r.output?.message?.content
        ?.map((c) => c.text ?? "")
        .join("")
        .trim() ?? "";
    const input = r.usage?.inputTokens,
      output = r.usage?.outputTokens;
    const cost =
      input != null && output != null && input > 0 && output >= 0
        ? price(model, input, output)
        : null;
    const outcome =
      r.stopReason === "max_tokens"
        ? "Truncated"
        : !text
          ? "Empty"
          : r.stopReason === "end_turn"
            ? "ok"
            : "Stopped";
    return {
      model,
      input,
      output,
      cost,
      text,
      latency: Date.now() - start,
      outcome,
      grade:
        outcome === "ok"
          ? grade(run, text)
          : outcome === "Truncated"
            ? text
              ? "Partial answer"
              : "No final text"
            : "—",
    };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    const reason: Record<string, string> = {
      AccessDeniedException: "Access denied",
      ValidationException: "Unsupported request",
      ThrottlingException: "Throttled",
      ResourceNotFoundException: "Unavailable",
    };
    return {
      ...base,
      latency: Date.now() - start,
      cost: reason[name] ? 0 : null,
      outcome: reason[name] ?? (name === "AbortError" ? "Timeout" : "Provider error"),
    };
  }
}
export async function handleLab(actor_id: string, data: RequestData): Promise<Reply> {
  async function rpc(action: string, p: object = {}) {
    const result = await (supabaseAdmin as SupabaseClient).rpc("ai_lab", { action, actor_id, p });
    if (result.error || !result.data) throw new Error("Lab storage unavailable");
    return result.data;
  }
  if (data.action === "access")
    return {
      access: Object.fromEntries(
        await Promise.all(keys.map(async (m) => [m, await availability(m)] as const)),
      ),
    };
  if (data.action !== "run") {
    const status = await rpc(data.action, data);
    return status.error ? { error: status.error } : { status: status as Status };
  }
  const { batch, task, selection, revision, limit } = data;
  const entries = selection.map((model) => ({ model, reserved: reserve(model, limit) }));
  const held = await rpc("reserve", { batch, task, revision, entries });
  if (held.ok !== true) return { error: held.error || "Reservation failed." };
  const results = await Promise.all(
    selection.map(async (model) => {
      const result = await infer(data, model);
      const { text, ...metrics } = result;
      try {
        await rpc("finish", { batch, ...metrics });
      } catch {
        return { ...result, cost: null, outcome: "Settlement pending" };
      }
      return result;
    }),
  );
  return { results, status: await rpc("status") };
}
