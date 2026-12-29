import { expect, test } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import { questionToDbRow, type BrainBoltQuestion } from "../quiz/validate";
import {
  project,
  rowPatch,
  draftPatch,
  studioInput,
  validateProposal,
  type StudioInput,
} from "./studio";
import { editSlide } from "./studio.server";
import type { AiProvider } from "./types";
const mcq = {
  type: "mcq",
  text: "Choose a city",
  options: ["Nile", "Kampala", "Elgon"],
  correctIndex: 1,
} as const;
const base = project(questionToDbRow({ ...mcq, options: [...mcq.options] }, 0));
const request: StudioInput = {
  quizId: crypto.randomUUID(),
  current: base,
  history: [],
  request: "Make it shorter",
};
test("supports all ten types without passing media or changing the answer or game state", () => {
  const choices = { options: ["A", "B"], correctIndex: 0 };
  const slides: BrainBoltQuestion[] = [
    { type: "mcq", text: "Q", ...choices },
    { type: "true_false", text: "Q", correct: true },
    { type: "ordering", text: "Q", items: ["a", "b", "c"] },
    { type: "type", text: "Q", acceptedAnswers: ["Kampala"] },
    { type: "map_pin", text: "Q", lat: 2, lng: 4 },
    { type: "feedback", text: "Q" },
    { type: "number", text: "Q", correctNumber: 1, min: 0, max: 2 },
    { type: "image_mcq", text: "Q", ...choices, imageUrl: "https://private.invalid/image" },
    { type: "audio", text: "Q", ...choices, audioUrl: "https://private.invalid/audio" },
    { type: "image_reveal", text: "Q", ...choices, imageUrl: "https://private.invalid/image" },
  ];
  for (const q of slides) {
    const current = project(questionToDbRow(q, 7));
    expect(JSON.stringify(current)).not.toContain("private.invalid");
    const result = validateProposal(current, {
      reply: "Updated",
      changes: { text: "New question", seconds: 30 },
    });
    if ("error" in result) throw Error(result.error);
    expect(rowPatch(current, result.next)).toEqual({ text: "New question", time_limit_sec: 30 });
    expect(draftPatch(current, result.next)).toEqual({ text: "New question", timeLimitSec: 30 });
    expect(rowPatch(result.next, current)).toEqual({ text: "Q", time_limit_sec: null });
  }
});
test("rejects changes outside the edit contract and invalid distractors", () => {
  for (const changes of [
    { correct: 2 },
    { is_playable: true },
    { text: " " },
    { points: 0 },
    { seconds: 301 },
    { options: ["Nile", "Jinja", "Elgon"] },
    { options: ["kampala", "Kampala", "Nile"] },
    { options: ["Nile", "Kampala"] },
  ]) {
    expect(validateProposal(base, { reply: "Edit", changes })).toHaveProperty("error");
  }
  expect(
    validateProposal(base, {
      reply: "Edit",
      changes: { options: ["Victoria", "Kampala", "Elgon"] },
    }),
  ).toHaveProperty("next");
  expect(
    studioInput.safeParse({ ...request, history: Array(5).fill({ request: "a", reply: "b" }) })
      .success,
  ).toBe(false);
});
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
        if (req.method === "GET" && req.url.includes("bolt_studio_v1"))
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
      expect(prompt.maxOutputTokens).toBe(2000);
      return { text: output, inputTokens: 25, outputTokens: 12, latencyMs: 30 };
    },
  };
  return { run: () => editSlide(db, "user", provider, request), events, calls: () => calls };
}
test("pause and rolling cap block paid requests", async () => {
  for (const f of [fixture(0, true), fixture(30)]) {
    expect(await f.run()).toHaveProperty("error");
    expect(f.calls()).toBe(0);
  }
});
test("accounts for valid and invalid output without logging content", async () => {
  const f = fixture(0, false, JSON.stringify({ reply: "Done", changes: { seconds: 25 } }));
  expect(await f.run()).toMatchObject({ next: { seconds: 25 } });
  expect(f.events.at(-1)).toMatchObject({ success: true, output_tokens: 12 });
  expect(JSON.stringify(f.events)).not.toContain(request.request);
  const invalid = fixture(0, false, "bad");
  expect(await invalid.run()).toHaveProperty("error");
  expect(invalid.events.at(-1)).toMatchObject({ success: false, error_kind: "invalid_output" });
});
