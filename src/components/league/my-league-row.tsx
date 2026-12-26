import { MobileIcon } from "@/components/MobileIcon";
import { Link } from "@tanstack/react-router";
import type { MyLeague } from "@/lib/leagues/api";
import { LEAGUE_STATUS_LABEL, finalPlacementLabel } from "@/lib/leagues/season";

/** One of the viewer's leagues: placement, name, games and points. Used by the hub and the profile. */
export function MyLeagueRow({ league: l }: { league: MyLeague }) {
  const champion = l.status === "completed" && l.standing_position === 1;
  const podium = l.standing_position != null && l.standing_position <= 3;
  return (
    <Link
      to="/leagues/$id"
      params={{ id: l.league_id }}
      className="flex items-center gap-3 px-4 py-3 hover:bg-background/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-volt"
    >
      <span
        className={`w-24 shrink-0 font-display italic uppercase leading-tight ${
          podium ? "text-volt text-lg" : "text-foreground/60 text-base"
        }`}
      >
        {champion && <span aria-hidden="true"><MobileIcon symbol="🏆" /> </span>}
        {finalPlacementLabel(l.standing_position, l.status)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold truncate">{l.name}</p>
        <p className="font-mono text-[10px] uppercase text-foreground/50">
          {LEAGUE_STATUS_LABEL[l.status]} · {l.competitions_played} game
          {l.competitions_played === 1 ? "" : "s"}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-display text-xl italic leading-none">{l.league_points}</p>
        <p className="font-mono text-[9px] uppercase text-foreground/40">pts</p>
      </div>
    </Link>
  );
}
