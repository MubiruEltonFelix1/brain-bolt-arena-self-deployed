import { turn, styles } from "./bolt-memory";
import { z } from "zod";
const short = z.string().trim().min(1).max(400);
export const coachInput = z
  .object({
    mode: z.enum(["explain", "chat", "practice", "plan"]),
    topic: short,
    key: z.string().trim().min(1).max(500).optional(),
    message: short.optional(),
    style: z.enum(styles).optional(),
    history: z.array(turn).max(4).optional(),
    previous: z.string().max(900).optional(),
    summary: z.string().max(500).optional(),
  })
  .refine((v) => v.mode !== "explain" || !!v.key)
  .refine((v) => v.mode !== "chat" || !!v.message);
export type CoachInput = z.infer<typeof coachInput>;
export const replySchema = z.object({ reply: z.string().trim().min(1).max(900) });
export const practiceSchema = z.object({
  question: short,
  choices: z
    .array(z.string().trim().min(1).max(140))
    .length(4)
    .refine((a) => new Set(a.map((s) => s.toLowerCase())).size === 4),
  correct: z.number().int().min(0).max(3),
  explanation: short,
});
export type CoachReply = z.infer<typeof replySchema> | z.infer<typeof practiceSchema>;
export type CoachResult =
  | { answer: CoachReply }
  | { error: "configuration" | "limit" | "paused" | "unavailable" | "invalid" };
