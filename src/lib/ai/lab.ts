import { z } from "zod";
import { practiceSchema } from "./companion";

// Standard us-east-1 pricing, USD per million tokens (microdollars per token).
export const models = {
  micro: ["Nova Micro", "amazon.nova-micro-v1:0", 0.035, 0.14],
  lite: ["Nova Lite", "amazon.nova-lite-v1:0", 0.06, 0.24],
  oss20: ["GPT-OSS 20B", "openai.gpt-oss-20b-1:0", 0.07, 0.3],
  oss120: ["GPT-OSS 120B", "openai.gpt-oss-120b-1:0", 0.15, 0.6],
  deepseek: ["DeepSeek V3.2", "deepseek.v3.2", 0.62, 1.85],
  nova2: ["Nova 2 Lite", "us.amazon.nova-2-lite-v1:0", 0.33, 2.75],
} as const;
export const tasks = {
  quiz: [
    "Quiz JSON",
    'Write one challenging but unambiguous question on Ugandan geography. Return a single JSON object only. No Markdown, code fences or preamble. Follow this exact shape: {"question":"...","choices":["A","B","C","D"],"correct":0,"explanation":"..."}. Replace the placeholders with four distinct answers (each at most 140 characters), a numeric zero-based index from 0 to 3 and a one-sentence explanation. Keep question and explanation under 400 characters each.',
  ],
  coach: [
    "Coaching",
    "A learner says Nairobi is the capital of Uganda. Give a kind correction and a memorable way to distinguish the two capitals in under 45 words.",
  ],
  culture: [
    "Uganda",
    "Which Ugandan district is home to the source of the Victoria Nile at Lake Victoria? Answer with just the district name.",
  ],
  logic: [
    "Reasoning",
    "A player earns 12 points per correct answer and loses 3 per miss. They answered 10 questions and scored 75. How many were correct? Return only the numeral.",
  ],
  language: [
    "Luganda",
    "In conversational Luganda, encourage a learner who missed two questions. Give one practical tip, then translate your reply into English.",
  ],
  custom: ["Custom", ""],
} as const;
export type Model = keyof typeof models;
export type Task = keyof typeof tasks;
export const keys = Object.keys(models) as Model[];
export const taskKeys = Object.keys(tasks) as Task[];
const model = z.enum(keys as [Model, ...Model[]]);
const task = z.enum(taskKeys as [Task, ...Task[]]);
const unique = (a: Model[]) => new Set(a).size === a.length;
const selection = z.array(model).min(1).max(3).refine(unique);
const revision = z.number().int().nonnegative();
export const bytes = (s: string) => new TextEncoder().encode(s).length;
export const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("access") }),
  z.object({
    action: z.literal("settings"),
    revision,
    cap: z.number().int().min(0).max(25000000),
    disabled: z.array(model).max(keys.length).refine(unique),
    profiles: z.record(task, selection),
  }),
  z.object({
    action: z.literal("run"),
    revision,
    batch: z.string().uuid(),
    task,
    selection,
    prompt: z
      .string()
      .trim()
      .min(1)
      .max(4000)
      .refine((s) => bytes(s) <= 4000),
    limit: z.union([
      z.literal(256),
      z.literal(512),
      z.literal(1024),
      z.literal(2048),
      z.literal("auto"),
    ]),
  }),
]);
export type RequestData = z.infer<typeof request>;
export type Run = Extract<RequestData, { action: "run" }>;
export function price(m: Model, input: number, output: number) {
  const [, , i, o] = models[m];
  return Math.ceil((Math.round(i * 1000) * input + Math.round(o * 1000) * output) / 1000);
}
export const isGpt = (m: Model) => m === "oss20" || m === "oss120";
export const outputLimit = (m: Model, limit: Run["limit"]) =>
  limit === "auto" ? (isGpt(m) ? 2048 : 512) : limit;
export const reserve = (m: Model, limit: Run["limit"]) => price(m, 8192, outputLimit(m, limit));
export function quizFormat(text: string) {
  const fence = /^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i.exec(text.trim());
  const json = fence ? fence[1] : text.trim();
  try {
    const parsed = practiceSchema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => i.path[0] ?? "object"))];
      return { grade: "Invalid format", detail: "Check quiz fields — " + fields.join(", ") };
    }
    return { grade: fence ? "Valid JSON in Markdown" : "Valid format", json };
  } catch {
    return {
      grade: "Invalid JSON",
      detail: "Expected a single JSON object without surrounding prose.",
    };
  }
}
export function grade(run: Run, text: string) {
  if (run.prompt !== tasks[run.task][1]) return "Manual review";
  if (run.task === "quiz") return quizFormat(text).grade;
  if (run.task === "logic" || run.task === "culture")
    return text.trim().toLowerCase() === (run.task === "logic" ? "7" : "jinja")
      ? "Exact match"
      : "Check answer";
  return "Manual review";
}
export type Metric = {
  model: Model;
  outcome: string;
  latency: number;
  cost: number | null;
  grade: string;
};
export type Result = Metric & { text: string; input?: number; output?: number };
export type Status = {
  cap: number;
  used: number;
  held: number;
  revision: number;
  paused: boolean;
  disabled: Model[];
  profiles: Partial<Record<Task, Model[]>>;
  stats: { model: Model; tests: number; successes: number; ms: number | null; spend: number }[];
  recent: (Metric & { batch: string; task: Task; started: string; reserved: number })[];
};
export type Reply = {
  error?: string;
  status?: Status;
  results?: Result[];
  access?: Record<string, string>;
};
