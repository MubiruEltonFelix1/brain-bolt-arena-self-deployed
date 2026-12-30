import type { Database } from "@/integrations/supabase/types";
import { computePoints } from "@/lib/game";
import { computeConfidenceScore, type ConfidenceLevel } from "@/lib/confidence-scoring";
import {
  geoCorrectness,
  getAnswerKind,
  numberRatio,
  type GeoRegion,
} from "@/lib/question-registry";
import { rankPlayers } from "@/lib/ranking";

export type Slide = Omit<Database["public"]["Tables"]["questions"]["Row"], "options"> & {
  options: string[];
};
export type Attempt = {
  choice?: number;
  number?: number;
  text?: string;
  order?: number[];
  pin?: { lat: number; lng: number };
  ms: number;
  confidence?: ConfidenceLevel;
};
export type Phase = "lobby" | "question" | "reveal" | "board" | "final";
export const names = [
  "Maya",
  "Jo",
  "Zee",
  "Elton",
  "Kai",
  "Ayo",
  "Lulu",
  "Sam",
  "Tari",
  "Bo",
  "Zuri",
  "Nia",
];
export function roster(size: number) {
  return Array.from({ length: size }, (_, i) => ({
    id: String(i),
    nickname:
      names[i % names.length] + (i >= names.length ? " " + (1 + Math.floor(i / names.length)) : ""),
    avatarId: "crew1-" + (i % 8) + (Math.floor(i / 8) % 4) + (i % 6),
    score: 0,
    streak: 0,
    joined_at: new Date(1000 + i).toISOString(),
  }));
}
export type Seat = ReturnType<typeof roster>[number];
const normalize = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");
export function quality(q: Slide, a: Attempt) {
  if (q.question_type === "feedback") return 0;
  switch (getAnswerKind(q.question_type)) {
    case "choice":
      return Number(q.correct_index === a.choice);
    case "number": {
      if (a.number == null || q.correct_number == null) return 0;
      const d = Math.abs(q.correct_number - a.number);
      return d <= (q.number_tolerance ?? 0)
        ? 1
        : numberRatio(d, q.number_min ?? 0, q.number_max ?? 100);
    }
    case "text":
      return Number(
        !!a.text && q.accepted_answers?.some((t) => normalize(t) === normalize(a.text!)),
      );
    case "order":
      return a.order?.length === q.options.length && a.order.length
        ? a.order.filter((x, i) => x === i).length / q.options.length
        : 0;
    case "geo":
      return a.pin
        ? geoCorrectness(a.pin, {
            lat: q.correct_lat,
            lng: q.correct_lng,
            maxDistanceKm: q.max_distance_km,
            region: q.geo_region as GeoRegion | null,
          })
        : 0;
  }
}
export function simulate(
  q: Slide,
  index: number,
  round: number,
  total: number,
  confidence: boolean,
): Attempt {
  const n = ((index + 1) * 137 + round * 71) % 101;
  const correct = n < 64;
  const answer: Attempt = {
    ms: Math.round(total * (0.08 + ((index * 43 + round * 7 + 19) % 85) / 100)),
    confidence: confidence && n % 3 ? "confident" : "safe",
  };
  switch (getAnswerKind(q.question_type)) {
    case "choice":
      answer.choice = correct
        ? q.correct_index
        : (q.correct_index + 1 + (n % Math.max(1, q.options.length - 1))) %
          Math.max(2, q.options.length);
      break;
    case "order":
      answer.order = q.options.map((_, i) => (correct ? i : q.options.length - 1 - i));
      break;
    case "number":
      answer.number = correct ? (q.correct_number ?? 0) : (q.number_min ?? 0);
      break;
    case "geo":
      answer.pin = correct
        ? { lat: q.correct_lat ?? 0, lng: q.correct_lng ?? 0 }
        : { lat: 0, lng: 0 };
      break;
    case "text":
      answer.text =
        q.question_type === "feedback"
          ? ["More like this", "Great round", "Can we repeat it?"][n % 3]
          : correct
            ? q.accepted_answers?.[0]
            : "Not sure";
  }
  return answer;
}
export function finishRound(q: Slide, seats: Seat[], answers: (Attempt | null)[], total: number) {
  return rankPlayers(
    seats.map((s, i) => {
      const a = answers[i];
      if (q.question_type === "feedback") return s;
      if (!a) return { ...s, streak: 0 };
      const ratio = quality(q, a);
      const isCorrect = ratio === 1;
      const points = computePoints({
        isCorrect: ratio > 0,
        streak: s.streak,
        responseMs: a.ms,
        timeLimitMs: total,
        basePoints: q.point_value || 1000,
      });
      const bonus = a.confidence
        ? computeConfidenceScore({ confidenceLevel: a.confidence, isCorrect, streak: s.streak })
            .points
        : 0;
      return {
        ...s,
        score: s.score + Math.round(points * ratio) * (q.double_points ? 2 : 1) + bonus,
        streak: isCorrect ? s.streak + 1 : 0,
      };
    }),
  );
}
