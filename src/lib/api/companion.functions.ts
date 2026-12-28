import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { coachInput, type CoachResult } from "@/lib/ai/companion";

export const askCompanion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(coachInput)
  .handler(async ({ data, context }): Promise<CoachResult> => {
    if (context.claims.is_anonymous) return { error: "unavailable" };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { BrainBoltAiService } = await import("@/lib/ai/service.server");
      return await new BrainBoltAiService().coach(supabaseAdmin, context.userId, data);
    } catch {
      return { error: "unavailable" };
    }
  });

export const getCoachUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { coachUsage } = await import("@/lib/ai/companion.server");
    return (await coachUsage(supabaseAdmin, context.userId)).map((r) => r.time);
  });
