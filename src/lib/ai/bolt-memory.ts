import { z } from "zod";
export const credits = 12;
export const hour = 3600000;
export const cooldown = 10000;
export const idle = 15 * 60000;
export function balance(times: number[], now: number) {
  const used = times.filter((t) => t > now - hour).sort((a, b) => b - a);
  const refill = used.length ? used[used.length - 1] + hour : 0;
  const unlock = Math.max(
    used.length ? used[0] + cooldown : 0,
    used.length >= credits ? used[credits - 1] + hour : 0,
  );
  return {
    left: Math.max(0, credits - used.length),
    wait: Math.max(0, Math.ceil((unlock - now) / 1000)),
    refill,
  };
}
export const styles = ["Balanced", "Simpler", "More detail", "Harder"] as const;
export const turn = z.object({ player: z.string().max(400), bolt: z.string().max(900) });
const memory = z.object({ time: z.number(), style: z.enum(styles), turns: z.array(turn).max(4) });
export type Memory = z.infer<typeof memory>;
export function readMemory(raw: string | null, now: number): Memory {
  try {
    const m = memory.parse(JSON.parse(raw ?? "null"));
    if (now >= m.time && now - m.time < idle) return m;
  } catch {
    /* missing or invalid */
  }
  return { time: 0, style: "Balanced", turns: [] };
}
