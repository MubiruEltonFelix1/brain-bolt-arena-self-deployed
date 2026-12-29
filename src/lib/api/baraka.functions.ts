import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { question, type Run, type Edition } from "@/lib/baraka";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

async function rpc(
  action: string,
  player_id: string,
  payload: unknown,
  rewind = false,
  premier = false,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as SupabaseClient).rpc(
    premier ? "premier_game" : rewind ? "rewind_game" : "baraka_game",
    {
      action,
      player_id,
      payload,
    },
  );
  if (error || !data) throw new Error("Challenge unavailable");
  return data;
}
const move = { run: z.string().uuid(), index: z.number().int().min(0).max(59) };
export const playBaraka = createServerFn({ method: "POST" })
  .validator(
    z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("board") }),
        z.object({ action: z.literal("start") }),
        z.object({ action: z.literal("next"), ...move }),
        z.object({
          action: z.literal("answer"),
          ...move,
          picks: z.array(z.string().trim().max(100)).max(6),
        }),
      ])
      .and(z.object({ premier: z.boolean().optional(), rewind: z.boolean().optional() })),
  )
  .handler(async ({ data }): Promise<Run> => {
    let id = getCookie(
      data.premier ? "premier_player" : data.rewind ? "rewind_player" : "baraka_fan",
    );
    if (!id || !z.string().uuid().safeParse(id).success) {
      id = crypto.randomUUID();
      if (data.action === "board") return rpc(data.action, id, data, data.rewind, data.premier);
      setCookie(
        data.premier ? "premier_player" : data.rewind ? "rewind_player" : "baraka_fan",
        id,
        {
          httpOnly: true,
          path: "/",
          sameSite: "lax",
          maxAge: 31536000,
          secure: import.meta.env.PROD,
        },
      );
    }
    if (data.action === "answer" && data.picks.some((v) => !v)) throw new Error("Empty answer");
    return rpc(data.action, id, data, data.rewind, data.premier);
  });
export const editBaraka = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({ version: z.number().int(), questions: z.array(question).min(1).max(60) }).nullable(),
  )
  .handler(async ({ data, context }): Promise<Edition> => {
    const gate = await context.supabase.rpc("is_admin");
    if (gate.error || gate.data !== true) throw new Error("Admin required");
    return rpc(data ? "edit" : "read", context.userId, data ?? {});
  });

export const trackFanPass = createServerFn({ method: "POST" })
  .validator(
    z.object({
      run: z.string().uuid(),
      premier: z.boolean().optional(),
      rewind: z.boolean().optional(),
      kind: z.enum(["x", "whatsapp", "download", "native"]),
    }),
  )
  .handler(async ({ data }) => {
    const player = getCookie(
      data.premier ? "premier_player" : data.rewind ? "rewind_player" : "baraka_fan",
    );
    if (!player) return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as SupabaseClient).rpc(
      data.premier ? "premier_engagement" : data.rewind ? "rewind_engagement" : "baraka_engagement",
      {
        p_run: data.run,
        p_player: player,
        p_kind: data.kind,
      },
    );
    if (error) throw new Error("Fan pass tracking unavailable");
  });
