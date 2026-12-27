import { useEffect, useState } from "react";
import { useAuthUser } from "@/hooks/use-auth-user";
import { supabase } from "@/integrations/supabase/client";
import { loadCrew, parseCrew, rememberCrew } from "@/lib/crew";

// A local match choice should always beat a profile request that finishes late.
export function usePlayerLook(arena = false) {
  const { user } = useAuthUser();
  const [look, setLook] = useState(loadCrew);
  const [picked, setPicked] = useState<string | null>(null);
  const owner = user?.id;

  useEffect(() => {
    let current = true;
    if (picked) {
      if (arena && owner) rememberArenaLook(owner, picked);
      return;
    }
    setLook(loadCrew());
    if (!owner) return;
    void supabase.from("profiles").select("avatar_id").eq("id", owner).maybeSingle()
      .then(({ data }) => {
        if (!current) return;
        if (arena) setLook(arenaLook(owner, data?.avatar_id));
        else if (data?.avatar_id && parseCrew(data.avatar_id)) setLook(data.avatar_id);
      });
    return () => { current = false; };
  }, [owner, picked, arena]);

  function choose(next: string) {
    setPicked(next);
    if (arena) {
      rememberCrew(next);
      if (owner) rememberArenaLook(owner, next);
    }
  }
  return [picked ?? look, choose] as const;
}

function rememberArenaLook(owner: string, id: string) {
  try { sessionStorage.setItem("arena-look:" + owner, id); } catch { /* storage is optional */ }
}

export function arenaLook(owner: string, profile?: string | null) {
  try {
    const custom = sessionStorage.getItem("arena-look:" + owner);
    if (custom && parseCrew(custom)) return custom;
  } catch { /* use profile */ }
  return profile && parseCrew(profile) ? profile : loadCrew();
}
