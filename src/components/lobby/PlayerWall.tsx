import { LobbyBot } from "./LobbyBot";
import { playerCountLabel } from "@/lib/terminology";
import { playerWallSlice, type LobbyLayout } from "@/lib/lobby-layout";
import type { LobbyReactionEvent } from "@/lib/lobby-reactions";

export type LobbyPlayer = {
  id: string;
  nickname: string;
  avatarId?: string | null;
  teamColor?: string | null;
};

/**
 * The lobby player wall.
 *
 * Height is bounded by `layout.playerCapacity`, so 100 players look exactly as
 * tidy as 8 and the join panel can never be pushed off screen. The count is
 * announced politely so a screen reader hears arrivals without being
 * interrupted mid-sentence.
 */
export function PlayerWall({
  players,
  layout,
  reactions,
  reactionFeed,
  currentPlayerId,
  overflowLabel = "more in the leaderboard",
}: {
  players: readonly LobbyPlayer[];
  layout: LobbyLayout;
  reactions?: Record<string, string>;
  reactionFeed?: readonly LobbyReactionEvent[];
  /** Highlights the player viewing a player-side lobby. */
  currentPlayerId?: string;
  /** Context-appropriate copy for seats omitted from a bounded wall. */
  overflowLabel?: string;
}) {
  const { visible, hiddenCount } = playerWallSlice(players, layout.playerCapacity);

  const columnClass =
    layout.playerColumns === 4
      ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
      : layout.playerColumns === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : "grid-cols-2";

  return (
    <section
      aria-labelledby="lobby-players-heading"
      className="border-2 border-border bg-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2
          id="lobby-players-heading"
          className="font-display text-2xl sm:text-3xl italic uppercase tracking-tight"
        >
          {players.length === 0 ? "No players yet" : playerCountLabel(players.length)}
        </h2>
        {reactionFeed && reactionFeed.length > 0 && (
          <div aria-live="off" className="flex items-center gap-1.5 flex-wrap justify-end">
            {reactionFeed.slice(-6).map((r) => (
              <span
                key={r.key}
                className="inline-flex items-center gap-1 px-2 py-0.5 border border-volt/30 bg-volt/10 font-mono text-[11px] text-foreground motion-safe:animate-join"
              >
                <span aria-hidden="true">{r.emoji}</span>
                <span className="truncate max-w-[7rem]">{r.nickname}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {players.length === 0 ? (
        <p className="text-sm text-foreground/60">
          Share the Game PIN or the QR code above. Players appear here the moment they join.
        </p>
      ) : (
        <>
          <p className="sr-only" role="status" aria-live="polite">
            {playerCountLabel(players.length)}
          </p>
          <ul className={`grid ${columnClass} gap-2`}>
            {visible.map((p) => {
              const activeEmoji = reactions?.[p.id];
              const isCurrentPlayer = p.id === currentPlayerId;
              return (
                <li
                  key={p.id}
                  className={`relative flex min-w-0 flex-col items-center gap-1 border bg-linear-to-t from-foreground/5 to-transparent px-2 pt-4 pb-2 motion-safe:animate-join transition-colors ${
                    isCurrentPlayer
                      ? "border-volt bg-volt/10"
                      : activeEmoji
                        ? "border-volt/50"
                        : "border-border"
                  }`}
                >
                  <LobbyBot player={p} cheering={Boolean(activeEmoji)} />
                  <div className="flex w-full items-center justify-center gap-1">
                    {p.teamColor && (
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0"
                        style={{ background: p.teamColor }}
                      />
                    )}
                    <span className="truncate text-sm font-bold" title={p.nickname}>
                      {p.nickname}
                    </span>
                    {isCurrentPlayer && (
                      <span className="font-mono text-[9px] uppercase tracking-widest text-volt">
                        You
                      </span>
                    )}
                  </div>
                  {activeEmoji && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 rounded-full bg-card p-1 text-xl leading-none motion-safe:animate-join"
                    >
                      {activeEmoji}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {hiddenCount > 0 && (
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              + {hiddenCount.toLocaleString()} {overflowLabel}
            </p>
          )}
        </>
      )}
    </section>
  );
}
