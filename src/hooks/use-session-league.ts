import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuthState } from "@/lib/auth-state";
import {
  getSessionLeagueContext,
  registerForLeague,
  type SessionLeagueContext,
} from "@/lib/leagues/api";
import { toastLeagueError } from "@/lib/leagues/errors";
import { logActionError } from "@/lib/errors";

/**
 * The league a live game counts for (if any), plus an inline register action.
 * Joining never waits on this: a failed lookup just means no banner.
 */
export function useSessionLeague(sessionId: string | null | undefined) {
  const { user, status } = useAuthState();
  const signedIn = status === "authenticated" && user != null;
  const [context, setContext] = useState<SessionLeagueContext | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!sessionId) return;
    try {
      setContext(await getSessionLeagueContext(sessionId));
    } catch (e) {
      logActionError(e, "load session league context");
      setContext(null);
    }
  }, [sessionId]);

  // The viewer's registration depends on who is signed in.
  useEffect(() => {
    if (status === "loading") return;
    void load();
  }, [load, status, user?.id]);

  const register = useCallback(async () => {
    if (!context) return;
    setBusy(true);
    try {
      await registerForLeague(context.league_id);
      toast.success("You're registered", {
        description: `This game counts for ${context.league_name}.`,
      });
      await load();
    } catch (e) {
      toastLeagueError(e, { context: "register from live game" });
    } finally {
      setBusy(false);
    }
  }, [context, load]);

  return { context, signedIn, register, busy };
}
