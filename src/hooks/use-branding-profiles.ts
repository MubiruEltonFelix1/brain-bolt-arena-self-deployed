import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useBrandingProfiles(userId?: string) {
  return useQuery({
    queryKey: ["branding-profiles", userId],
    enabled: !!userId,
    staleTime: 0,
    queryFn: async () => {
      const { data: owner, error: authError } = await supabase.rpc("current_principal_id");
      if (authError || !owner) throw authError ?? new Error("Missing profile owner");
      const { data, error } = await supabase
        .from("branding_profiles")
        .select("id, organization_name, logo_url, primary_color, secondary_color")
        .eq("owner_principal_id", owner)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return { owner, profiles: data.map((p) => ({ ...p, owner_principal_id: owner })) };
    },
  });
}
