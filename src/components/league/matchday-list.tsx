import type { LeagueMatchday } from "@/lib/leagues/api";

const STATUS: Record<LeagueMatchday["status"], { label: string; tone: string }> = {
  draft: { label: "Upcoming", tone: "text-foreground/50 border-border" },
  scheduled: { label: "Upcoming", tone: "text-foreground/50 border-border" },
  lobby_open: { label: "Lobby open", tone: "text-pink-shock border-pink-shock/50" },
  running: { label: "Live", tone: "text-pink-shock border-pink-shock/60" },
  completed: { label: "Finished", tone: "text-volt border-volt/40" },
  cancelled: { label: "Cancelled", tone: "text-foreground/40 border-border" },
};

function when(m: LeagueMatchday): string | null {
  const iso = m.completed_at ?? m.started_at ?? m.scheduled_start_at;
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Every game in the league, newest first. */
export function MatchdayList({
  matchdays,
  emptyText = "No matchdays yet. They appear here as soon as the host starts one.",
}: {
  matchdays: readonly LeagueMatchday[];
  emptyText?: string;
}) {
  const ordered = [...matchdays].sort((a, b) => b.matchday - a.matchday);
  return (
    <section aria-labelledby="matchdays-heading" className="space-y-3">
      <h2 id="matchdays-heading" className="font-display text-2xl italic uppercase">
        Matchdays <span className="text-foreground/40">· {matchdays.length}</span>
      </h2>
      {ordered.length === 0 ? (
        <div className="border-2 border-dashed border-border p-8 text-center text-sm text-foreground/50">
          {emptyText}
        </div>
      ) : (
        <ol className="bg-card border border-border divide-y divide-border">
          {ordered.map((m) => {
            const s = STATUS[m.status];
            const date = when(m);
            return (
              <li key={m.competition_id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="font-display text-xl italic w-9 shrink-0 text-foreground/60">
                  {String(m.matchday).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold truncate">{m.quiz_title ?? "Quiz"}</p>
                  <p className="font-mono text-[10px] uppercase text-foreground/50">
                    Matchday {m.matchday}
                    {date && ` · ${date}`}
                    {m.player_count > 0 &&
                      ` · ${m.player_count} player${m.player_count === 1 ? "" : "s"}`}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono text-[10px] uppercase px-2 py-0.5 border ${s.tone}`}
                >
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
