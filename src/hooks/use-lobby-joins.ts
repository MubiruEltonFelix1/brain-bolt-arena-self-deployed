import { recordIssue } from "@/lib/runtime-health";
import { useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { joinReceiver, type Seat } from "@/lib/lobby-joins";

export function useLobbyJoins(
  sessionId: string,
  apply: (seats: Seat[]) => void,
  resync: () => void,
) {
  const receiver = useRef<ReturnType<typeof joinReceiver> | null>(null);
  const latest = useRef({ apply, resync });
  latest.current = { apply, resync };
  useEffect(() => {
    const queue = joinReceiver(
      async (ids) => {
        const { data, error } = await supabase
          .from("participants")
          .select("id,nickname,score,streak,confidence_streak,team_id,avatar_id,joined_at")
          .eq("session_id", sessionId)
          .in("id", ids)
          .order("joined_at")
          .abortSignal(AbortSignal.timeout(8000))
          .returns<Seat[]>();
        if (error) throw error;
        return data ?? [];
      },
      (seats) => latest.current.apply(seats),
      () => {
        recordIssue("roster");
        latest.current.resync();
      },
    );
    receiver.current = queue;
    return () => {
      queue.dispose();
      receiver.current = null;
    };
  }, [sessionId]);
  return useCallback((msg: unknown) => receiver.current?.receive(msg), []);
}
