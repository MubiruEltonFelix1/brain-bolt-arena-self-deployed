import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export function RecentSessions({
  owner,
  quizzes,
}: {
  owner: string;
  quizzes: { id: string; title: string }[];
}) {
  const sessions = useQuery({
    queryKey: ["recent-host-sessions", owner],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id,quiz_id,code,status,created_at")
        .eq("host_id", owner)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
  });
  if (sessions.isError)
    return <button onClick={() => void sessions.refetch()}>Couldn’t load sessions. Retry</button>;
  if (!sessions.data?.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-bold">Recent sessions</h2>
      {sessions.data.map((session) => (
        <Link
          key={session.id}
          to="/host/$sessionId"
          params={{ sessionId: session.id }}
          className="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 hover:text-volt"
        >
          <span className="min-w-0">
            <span className="block truncate font-bold">
              {quizzes.find((q) => q.id === session.quiz_id)?.title ?? "Game " + session.code}
            </span>
            <span className="text-xs text-foreground/65">
              {new Date(session.created_at).toLocaleDateString()} ·{" "}
              {session.status === "ended" ? "Finished" : "PIN " + session.code}
            </span>
          </span>
          <span className="text-sm text-volt shrink-0">
            {session.status === "ended" ? "View results" : "Resume"} →
          </span>
        </Link>
      ))}
    </section>
  );
}
