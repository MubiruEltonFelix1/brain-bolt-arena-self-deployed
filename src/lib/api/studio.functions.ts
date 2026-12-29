import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { studioInput, type StudioResult } from "@/lib/ai/studio";

export const proposeSlideEdit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(studioInput)
  .handler(async ({ context, data }): Promise<StudioResult> => {
    const denied = { error: "You need quiz editing access to use Studio." };
    if (context.claims.is_anonymous) return denied;
    try {
      const gate = await context.supabase.rpc("can", {
        p_action: "ai.generate_questions",
        p_resource: data.quizId,
      });
      if (gate.error || gate.data !== true) return denied;
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { BrainBoltAiService } = await import("@/lib/ai/service.server");
      return await new BrainBoltAiService().editSlide(supabaseAdmin, context.userId, data);
    } catch {
      return { error: "Bolt is unavailable right now. Please try again." };
    }
  });
