import { Swords, Zap, Heart, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
export const modes = {
  quick: {
    title: "Quick match",
    description: "Find a rival for a ranked Bolt Duel. Five questions, 60 seconds.",
    icon: Swords,
    art: "/arena/editorial/knight.webp",
  },
  friend: {
    title: "Challenge a friend",
    description: "Share a private link. Same five questions, no ranking pressure.",
    icon: Users,
    art: "/arena/editorial/web.webp",
  },
  blitz: {
    title: "Blitz",
    description: "30 seconds. Answer as many as you can before time runs out.",
    icon: Zap,
    art: "/arena/editorial/pole.webp",
  },
  survival: {
    title: "Survival",
    description: "Three lives. Each mistake costs one. Last up to 90 seconds.",
    icon: Heart,
    art: "/arena/photos/space.webp",
  },
};
export type Mode = keyof typeof modes;
export type Game = {
  id: string;
  mode: Mode;
  status: "waiting" | "invite" | "expired" | "ready" | "playing" | "done" | "pending";
  points: number;
  opponent: number | null;
  step: number;
  total: number;
  lives: number;
  remaining: number;
  countdown: number;
  correct: boolean | null;
  question?: { text: string; options: string[] };
};
export type Board = {
  board: { name: string; value: number; rank: number; me: boolean }[];
  recent: { id: string; mode: Mode; live: boolean }[];
};

export const primary =
  "min-h-12 rounded-xl px-5 bg-volt text-black font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60";
export const panel = "rounded-3xl bg-[#0a1a2a] border border-white/10 p-5 sm:p-7 space-y-5";

export async function request<T>(action: string, game?: string, step?: number, choice?: number) {
  const { data, error } = await supabase.rpc("bolt_play", { action, game, step, choice });
  if (error) throw new Error(error.message);
  return data as T;
}
export function message(e: unknown) {
  const text = e instanceof Error ? e.message : "";
  if (text === "Finish your current duel first") return text;
  if (text === "Arena closed") return "The Arena is temporarily closed.";
  if (text === "Invitation unavailable" || text === "Game unavailable")
    return "This game is private, full or no longer available.";
  if (text === "Insufficient questions")
    return "There aren’t enough published questions to start a game.";
  return "Couldn’t connect to Play. Try again.";
}
