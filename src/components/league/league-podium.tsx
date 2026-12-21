import { PlayerAvatar } from "@/components/PlayerAvatar";
import { seasonPodium } from "@/lib/leagues/season";
import type { LeagueTableRow } from "@/lib/leagues/api";

const PLACE = [
  { label: "Champion", accent: "text-volt", border: "border-volt", size: 72 },
  { label: "2nd", accent: "text-cyan-jolt", border: "border-cyan-jolt/60", size: 52 },
  { label: "3rd", accent: "text-amber-spark", border: "border-amber-spark/60", size: 52 },
];

/** Final top three of the official table, shown once a season is over. */
export function LeaguePodium({ rows }: { rows: readonly LeagueTableRow[] }) {
  const top = seasonPodium(rows);
  if (top.length === 0) return null;
  const [champion, ...rest] = top;

  return (
    <section
      aria-labelledby="podium-heading"
      className="relative overflow-hidden border-2 border-volt bg-card p-6 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 size-48 rounded-full bg-volt/10 blur-3xl"
      />
      <div className="relative space-y-5">
        <p
          id="podium-heading"
          className="font-mono text-[10px] uppercase tracking-[0.22em] text-volt"
        >
          Final standings
        </p>
        <div className="space-y-2">
          <PlayerAvatar
            avatarId={champion.avatar_id}
            seed={champion.profile_id}
            size={PLACE[0].size}
            className={`mx-auto border-2 ${PLACE[0].border}`}
          />
          <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
            {PLACE[0].label}
          </p>
          <p className="font-display text-4xl italic uppercase leading-none break-words">
            {champion.display_name}
          </p>
          <p className="font-mono text-xs uppercase text-foreground/60">
            {champion.league_points} pts · {champion.wins} win{champion.wins === 1 ? "" : "s"}
          </p>
        </div>
        {rest.length > 0 && (
          <ol className="grid grid-cols-2 gap-3" aria-label="Runners-up">
            {rest.map((r, i) => {
              const place = PLACE[i + 1];
              return (
                <li
                  key={r.profile_id}
                  className="border border-border bg-background/40 p-3 space-y-1"
                >
                  <PlayerAvatar
                    avatarId={r.avatar_id}
                    seed={r.profile_id}
                    size={place.size}
                    className={`mx-auto border-2 ${place.border}`}
                  />
                  <p className={`font-mono text-[10px] uppercase ${place.accent}`}>{place.label}</p>
                  <p className="font-bold truncate">{r.display_name}</p>
                  <p className="font-mono text-[10px] uppercase text-foreground/50">
                    {r.league_points} pts
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
