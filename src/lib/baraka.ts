export const poster = "/baraka.png";
export const feature = {
  id: "baraka",
  title: "How well do you know Joshua Baraka?",
  arena_category: "Music",
  difficulty: "Fan challenge",
  question_count: 15,
};
export const rounds = ["Soundcheck", "First steps", "Roll call", "On the road", "The encore"];
export const sources = [
  [
    "MTN Pulse",
    "https://pulse.mtn.co.ug/pulse-feature-rising-star-joshua-baraka-opens-up-music-studies-family-and-more/",
  ],
  [
    "Rolling Stone Africa",
    "https://rollingstoneafrica.com/music/music-features/joshua-baraka-the-pride-of-uganda/",
  ],
  [
    "OkayAfrica",
    "https://www.okayafrica.com/ugandas-soul-baring-star-joshua-baraka-is-creating-networks-for-east-african-music/198918",
  ],
  ["Biography & discography", "https://en.wikipedia.org/wiki/Joshua_Baraka"],
];
export function title(n: number) {
  return n === 15
    ? "Baraka Royalty"
    : n >= 14
      ? "Baraka Superfan"
      : n >= 12
        ? "Certified Baraka Fan"
        : n >= 9
          ? "Playlist Regular"
          : n >= 6
            ? "Casual Listener"
            : "New to Baraka";
}
import { z } from "zod";
const field = z.string().trim().min(1).max(100);
export const question = z
  .object({
    kind: z.enum([
      "Pick one",
      "True or false",
      "Pick two",
      "Type it",
      "Number",
      "Map pin",
      "Match",
      "Put in order",
    ]),
    prompt: z.string().trim().min(1).max(300),
    fact: z.string().trim().min(1).max(500),
    source: z
      .number()
      .int()
      .min(0)
      .max(sources.length - 1),
    seconds: z.number().int().min(10).max(120),
    options: z.array(field).max(6),
    targets: z.array(field).optional(),
    key: z.array(field).min(1).max(6),
  })
  .refine((q) => {
    const { kind, options: o, key: k } = q;
    if (kind === "Map pin")
      return (
        !o.length &&
        k.length === 2 &&
        k.every((v, i) => /^-?\d+(\.\d+)?$/.test(v) && Math.abs(Number(v)) <= (i ? 180 : 90))
      );
    if (kind === "Type it" || kind === "Number")
      return (
        !o.length &&
        k.length === 1 &&
        k[0].length <= 36 &&
        (kind !== "Number" || /^\d+$/.test(k[0]))
      );
    if (
      o.length < 2 ||
      new Set(o).size !== o.length ||
      new Set(k).size !== k.length ||
      !k.every((v) => o.includes(v))
    )
      return false;
    if (kind === "Match") return k.length === o.length && q.targets?.length === o.length;
    return k.length === (kind === "Put in order" ? o.length : kind === "Pick two" ? 2 : 1);
  });
export type Question = z.infer<typeof question>;
export type Edition = { questions: Question[]; version: number };
export type Run = {
  version: number;
  badge: number | null;
  run: string;
  index: number;
  question: Omit<Question, "key" | "fact" | "source">;
  remaining: number;
  score: number;
  reveal: null | { win: boolean; expired: boolean; key: string[]; fact: string; source: number };
  board: { badge: number; best: number; rank: number }[];
  others: number;
  percent: number | null;
  best: number | null;
  rank: number | null;
};
