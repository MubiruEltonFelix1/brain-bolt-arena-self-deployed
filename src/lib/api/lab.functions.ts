import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { request, type Reply } from "@/lib/ai/lab";

export const lab = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(request)
  .handler(async ({ context, data }): Promise<Reply> => {
    if (context.claims.is_anonymous) return { error: "Admin access required." };
    const gate = await context.supabase.rpc("is_admin");
    if (gate.error || gate.data !== true) return { error: "Admin access required." };
    try {
      const { handleLab } = await import("@/lib/ai/lab.server");
      return await handleLab(context.userId, data);
    } catch {
      return { error: "Lab unavailable. Refresh to check reservations before retrying." };
    }
  });
