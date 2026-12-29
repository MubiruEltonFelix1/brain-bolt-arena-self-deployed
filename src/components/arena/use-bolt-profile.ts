import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { preferences, type Preferences } from "@/lib/ai/bolt-profile";

export function useBoltProfile(owner: string, open: boolean) {
  const client = useQueryClient();
  const queryKey = ["bolt-preferences", owner];
  const profile = useQuery({
    queryKey,
    enabled: open,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bolt_preferences")
        .select("style,focus,use_results")
        .eq("owner", owner)
        .maybeSingle();
      if (error) throw error;
      return data ? preferences.parse(data) : null;
    },
  });
  const mutation = useMutation({
    mutationFn: async (next: Preferences | null) => {
      const table = supabase.from("bolt_preferences");
      const { error } = await (next
        ? table.upsert({ owner, ...preferences.parse(next) })
        : table.delete().eq("owner", owner));
      if (error) throw error;
      return next;
    },
    onSuccess: async (value) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, value);
    },
  });
  return { profile, mutation };
}
