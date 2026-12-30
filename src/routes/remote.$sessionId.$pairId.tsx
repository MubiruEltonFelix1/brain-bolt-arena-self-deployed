import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { remotePath } from "@/lib/remote-link";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/remote/$sessionId/$pairId")({ component: ConnectRemote });
function ConnectRemote() {
  const { sessionId, pairId } = Route.useParams();
  const path = remotePath(sessionId, pairId);
  const gate = useAuthGate({ reason: "host", path: path ?? "", enabled: !!path });
  const owner = gate.user?.id;
  const room = useQuery({
    queryKey: ["remote-check", owner, sessionId, pairId],
    enabled: !!path && !!owner && !gate.error,
    retry: 1,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("host_id,status")
        .eq("id", sessionId)
        .eq("host_id", owner!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const ready =
    !!path &&
    !!owner &&
    !gate.error &&
    room.data?.host_id === owner &&
    ["lobby", "active"].includes(room.data.status);
  useEffect(() => {
    if (ready) location.replace("/host/" + sessionId + "#remote=" + pairId);
  }, [ready, sessionId, pairId]);
  return (
    <main className="mx-auto max-w-md space-y-5 p-7">
      <h1 className="font-display text-4xl">BrainBolt Remote</h1>
      <p role="status">
        {!path
          ? "This remote link is invalid."
          : gate.error || room.isError
            ? "Couldn’t check the game."
            : !owner || room.isPending
              ? "Checking the host account…"
              : !room.data
                ? "Game unavailable. Make sure you’re signed in as the host."
                : ready
                  ? "Connecting to your game…"
                  : "This game is no longer open."}
      </p>
      {(gate.error || room.isError) && <button onClick={() => location.reload()}>Retry</button>}
      <Link className="block text-volt" to="/remote">
        Scan remote QR
      </Link>
      <Link className="block" to="/hosting">
        Back to Host
      </Link>
    </main>
  );
}
