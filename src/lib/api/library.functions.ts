import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { shelves, emptyLibrary } from "../library";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
type Context = { supabase: SupabaseClient; userId: string };
const key = "library_v2";
export const libraryRead = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as unknown as Context;
    const { data, error } = await supabase
      .from("user_preferences")
      .select("value,updated_at")
      .eq("user_id", userId)
      .eq("key", key)
      .maybeSingle();
    if (error) throw new Error("Library preferences unavailable");
    return {
      value: data ? shelves.parse(data.value) : emptyLibrary,
      version: (data?.updated_at ?? null) as string | null,
    };
  });
export const librarySave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ value: shelves, version: z.string().nullable() }))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context as unknown as Context;
    const next = { value: data.value, updated_at: new Date().toISOString() };
    const table = supabase.from("user_preferences");
    const query = data.version
      ? table.update(next).eq("user_id", userId).eq("key", key).eq("updated_at", data.version)
      : table.insert({ ...next, key, user_id: userId });
    const { data: row, error } = await query.select("updated_at").single();
    if (error || !row) throw new Error("Could not save changes");
    return row.updated_at as string;
  });
