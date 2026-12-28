import { expect, test } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { BrainBoltAiService } from "./service.server";
import { coachInput, practiceSchema } from "./companion";
import type { AiProvider } from "./types";

function fixture(count: number, paused = false, output = '{"reply":"A tip"}') {
  const entries = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    created_at: new Date(Date.now() - (i + 1) * 30000).toISOString(),
  }));
  const events: Record<string, unknown>[] = [];
  let calls = 0;
  const db = createClient("http://localhost:9999", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: (async (url, init) => {
        const req = new Request(url, init);
        if (req.method === "GET" && req.url.includes("ai.bolt_coach"))
          return Response.json(entries);
        if (req.method === "GET") return Response.json([{ estimated_cost_usd: paused ? 1 : 0 }]);
        events.push(await req.json());
        if (req.method === "POST") {
          entries.push({ id: "slot", created_at: new Date().toISOString() });
          return Response.json({ id: "slot" });
        }
        return new Response(null, { status: 204 });
      }) as typeof fetch,
    },
  });
  const provider: AiProvider = {
    name: "test",
    modelId: "deepseek.v3.2",
    pricing: { inputPerMTok: 1, outputPerMTok: 1 },
    async generate(prompt) {
      calls++;
      expect(prompt.maxOutputTokens).toBe(1200);
      return { text: output, inputTokens: 25, outputTokens: 12, latencyMs: 30 };
    },
  };
  const service = new BrainBoltAiService({ provider });
  return {
    db,
    events,
    calls: () => calls,
    run: () => service.coach(db, "user", { mode: "explain", topic: "Chess", key: "Knight" }),
  };
}

test("coach enforces the usage limit and kill switch before generation", async () => {
  for (const f of [fixture(12), fixture(0, true)]) {
    expect(await f.run()).toHaveProperty("error");
    expect(f.calls()).toBe(0);
    expect(f.events).toHaveLength(0);
  }
});
test("last slot records model usage without conversation text", async () => {
  const f = fixture(11);
  expect(await f.run()).toEqual({ answer: { reply: "A tip" } });
  expect(f.events[1]).toMatchObject({ success: true, input_tokens: 25, output_tokens: 12 });
  expect(JSON.stringify(f.events)).not.toContain("Knight");
  expect(await f.run()).toEqual({ error: "limit" });
  expect(f.calls()).toBe(1);
});
test("invalid AI output is withheld and accounted for", async () => {
  const f = fixture(0, false, "not json");
  expect(await f.run()).toEqual({ error: "invalid" });
  expect(f.events[1]).toMatchObject({ success: false, error_kind: "invalid_output" });
});
test("practice validation rejects duplicates and invalid keys", () => {
  const q = {
    question: "Pick one",
    choices: ["A", "B", "C", "D"],
    correct: 1,
    explanation: "Second option",
  };
  expect(practiceSchema.safeParse(q).success).toBe(true);
  expect(practiceSchema.safeParse({ ...q, correct: 4 }).success).toBe(false);
  expect(practiceSchema.safeParse({ ...q, choices: ["a", "A", "b", "d"] }).success).toBe(false);
  expect(
    coachInput.safeParse({ mode: "chat", topic: "Geography", message: "x".repeat(401) }).success,
  ).toBe(false);
});
test("cooldown rejects an immediate repeat before inference", async () => {
  const f = fixture(0);
  await f.run();
  expect(await f.run()).toEqual({ error: "limit" });
  expect(f.calls()).toBe(1);
});
