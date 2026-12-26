import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listAdminAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ page: z.number().int().min(0).max(1000000) }))
  .handler(async ({ context, data }) => {
    const { data: admin, error: gateError } = await context.supabase.rpc("is_admin");
    if (gateError || admin !== true) throw new Error("Could not verify admin access.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const size = 25;
    // Deliberately exclude payloads and raw resource identifiers.
    const { data: rows, error } = await supabaseAdmin
      .from("audit_logs" as never)
      .select("id,actor_id,action,resource_type,created_at")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(data.page * size, (data.page + 1) * size)
      .returns<
        Array<{
          id: string;
          actor_id: string | null;
          action: string;
          resource_type: string;
          created_at: string;
        }>
      >();
    if (error || !rows) throw new Error("Audit history unavailable.");
    return {
      more: rows.length > size,
      events: rows
        .slice(0, size)
        .map(({ actor_id, ...event }) => ({ ...event, actor: actor_id?.slice(0, 8) ?? "system" })),
    };
  });
