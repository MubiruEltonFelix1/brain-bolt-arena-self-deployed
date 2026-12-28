import { downloadTable } from "@/lib/leagues/export";
import { useEffect, useState } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { SkeletonList } from "@/components/EmptyState";
import { getLeagueTable, type LeagueTableRow } from "@/lib/leagues/api";
import { logActionError } from "@/lib/errors";

type View = "all" | "registered";

type Scoring = { first: number; second: number; third: number; participation: number };

const ACCENT = ["text-volt", "text-cyan-jolt", "text-amber-spark"];

/**
 * League standings with the two views. "All players" (default) ranks everyone
 * who played with an account by each game's finishing order; "Registered
 * only" is the official table, re-ranked among registered players.
 */
export function StandingsTable({
  leagueId,
  scoring,
  viewerId,
  downloadable = false,
  reloadKey = 0,
}: {
  leagueId: string;
  scoring: Scoring;
  viewerId?: string | null;
  /** Bump to refetch, e.g. when a game in the league finishes. */
  downloadable?: boolean;
  reloadKey?: number;
}) {
  const [view, setView] = useState<View>("all");
  const [rows, setRows] = useState<LeagueTableRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getLeagueTable(leagueId, view === "registered")
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((e) => {
        logActionError(e, "load league standings");
        if (!cancelled) {
          setRows(null);
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [leagueId, view, reloadKey, attempt]);

  function choose(next: View) {
    if (next === view) return;
    setRows(null);
    setView(next);
  }

  const tab =
    "min-h-11 px-3 py-2 font-mono text-[11px] uppercase tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-volt";

  return (
    <section aria-labelledby="standings-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="standings-heading" className="font-display text-2xl italic uppercase">
          Standings
        </h2>
        {downloadable && rows?.length ? (
          <button
            className="min-h-11 font-bold text-volt"
            onClick={() =>
              downloadTable("standings-" + view, [
                ["Rank", "Player", "Points", "Games", "Wins", "Podiums", "Score"],
                ...rows.map((r) => [
                  r.standing_position,
                  r.display_name,
                  r.league_points,
                  r.competitions_played,
                  r.wins,
                  r.podiums,
                  r.total_score,
                ]),
              ])
            }
          >
            Export CSV
          </button>
        ) : null}
        <div
          role="group"
          aria-label="Standings view"
          className="grid grid-cols-2 border border-border bg-card"
        >
          <button
            type="button"
            aria-pressed={view === "all"}
            onClick={() => choose("all")}
            className={`${tab} ${view === "all" ? "bg-volt text-background" : "text-foreground/70 hover:text-volt"}`}
          >
            All players
          </button>
          <button
            type="button"
            aria-pressed={view === "registered"}
            onClick={() => choose("registered")}
            className={`${tab} ${view === "registered" ? "bg-volt text-background" : "text-foreground/70 hover:text-volt"}`}
          >
            Registered only
          </button>
        </div>
      </div>

      <p className="text-xs text-foreground/60" aria-live="polite">
        {view === "all"
          ? "Everyone who played with an account. Points follow each game's finishing order."
          : "The official table. Only registered players, re-ranked in every game."}
      </p>

      {failed ? (
        <div className="border border-border bg-card p-6 text-center space-y-3">
          <p className="text-sm text-foreground/70">We couldn't load the standings.</p>
          <button
            type="button"
            onClick={() => setAttempt((a) => a + 1)}
            className="min-h-11 border border-border px-4 font-mono text-xs uppercase hover:border-volt hover:text-volt"
          >
            Try again
          </button>
        </div>
      ) : rows === null ? (
        <SkeletonList rows={3} height="h-16" />
      ) : rows.length === 0 ? (
        <div className="border-2 border-dashed border-border p-8 text-center text-sm text-foreground/50">
          {view === "all"
            ? "No results yet. The table fills in after the first matchday."
            : "No registered players have finished a game yet."}
        </div>
      ) : (
        <ol className="bg-card border border-border divide-y divide-border">
          {rows.map((s) => {
            const accent = ACCENT[s.standing_position - 1] ?? "text-foreground/60";
            const isViewer = viewerId != null && s.profile_id === viewerId;
            return (
              <li
                key={s.profile_id}
                className={`flex items-center gap-3 px-4 py-3 sm:px-5 ${isViewer ? "bg-volt/5" : ""}`}
              >
                <span className={`font-display text-2xl italic w-9 shrink-0 ${accent}`}>
                  {String(s.standing_position).padStart(2, "0")}
                </span>
                <PlayerAvatar avatarId={s.avatar_id} seed={s.profile_id} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold truncate">{s.display_name}</span>
                    {isViewer && (
                      <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-volt/50 text-volt">
                        You
                      </span>
                    )}
                    {view === "all" && !s.is_registered && (
                      <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-border text-foreground/50">
                        Unregistered
                      </span>
                    )}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-foreground/50 mt-0.5">
                    {s.competitions_played} game{s.competitions_played === 1 ? "" : "s"} · {s.wins}{" "}
                    win
                    {s.wins === 1 ? "" : "s"} · {s.podiums} podium{s.podiums === 1 ? "" : "s"}
                    {s.avg_accuracy != null && ` · ${Number(s.avg_accuracy)}% accuracy`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-display text-xl italic leading-none">{s.league_points}</p>
                  <p className="font-mono text-[9px] uppercase text-foreground/40">pts</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="font-mono text-[10px] uppercase text-foreground/40">
        Points per game: 1st {scoring.first} · 2nd {scoring.second} · 3rd {scoring.third} · others{" "}
        {scoring.participation}. Ties break on wins, podiums, total score, then accuracy.
      </p>
    </section>
  );
}
