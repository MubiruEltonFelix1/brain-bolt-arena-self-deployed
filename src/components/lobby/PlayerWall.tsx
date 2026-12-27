import { CrewStage } from "./CrewStage";
import { parseCrew } from "@/lib/crew";
import { MobileIcon } from "@/components/MobileIcon";
import { useEffect, useState } from "react";
import { LobbyBot } from "./LobbyBot";
import { playerCountLabel } from "@/lib/terminology";
import { crowdLayout, playerWallSlice, type LobbyLayout } from "@/lib/lobby-layout";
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
  host = false,
  players,
  layout,
  reactions,
  reactionFeed,
  currentPlayerId,
  overflowLabel = "more in the leaderboard",
}: {
  host?: boolean;
  players: readonly LobbyPlayer[];
  layout: LobbyLayout;
  reactions?: Record<string, string>;
  reactionFeed?: readonly LobbyReactionEvent[];
  /** Highlights the player viewing a player-side lobby. */
  currentPlayerId?: string;
  /** Context-appropriate copy for seats omitted from a bounded wall. */
  overflowLabel?: string;
}) {
  const capacity = layout.playerCapacity;
  const pages = host ? Math.ceil(players.length / capacity) : 1;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (host && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
  }, [host]);
  const page = index % Math.max(1, pages);
  useEffect(() => {
    if (pages < 2 || paused) return;

    const timer = window.setInterval(() => setIndex((i) => (i + 1) % pages), 6500);
    return () => window.clearInterval(timer);
  }, [pages, paused]);
  const { visible, hiddenCount } = playerWallSlice(
    host ? players.slice(page * capacity, (page + 1) * capacity) : players,
    capacity,
  );

  const stage = host && players.some((p) => parseCrew(p.avatarId));
  const { columns, rows } = crowdLayout(visible.length, layout);
  const columnClass = stage
    ? "crew-seat"
    : host
      ? "w-1/2 sm:w-1/3 lg:w-1/4"
      : layout.playerColumns === 4
        ? "w-1/2 sm:w-1/3 xl:w-1/4"
        : layout.playerColumns === 3
          ? "w-1/2 sm:w-1/3"
          : "w-1/2";

  return (
    <section
      aria-labelledby="lobby-players-heading"
      className="relative min-w-0 overflow-hidden rounded-2xl bg-card p-4 flex flex-col gap-3"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at 50% 110%, var(--cyan-jolt) -240%, transparent 72%), radial-gradient(color-mix(in srgb, var(--foreground) 9%, transparent) 1px, transparent 1px)",
        backgroundSize: "auto, 18px 18px",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="lobby-players-heading"
          className="font-display text-2xl sm:text-3xl italic uppercase tracking-tight"
        >
          {players.length === 0 ? "No players yet" : playerCountLabel(players.length)}
        </h2>
        {reactionFeed && reactionFeed.length > 0 && (
          <div
            aria-live="off"
            className="flex items-center gap-1.5 min-w-0 overflow-hidden justify-end"
          >
            {reactionFeed.slice(-2).map((r) => (
              <span
                key={r.key}
                className="inline-flex items-center gap-1 px-2 py-0.5 border border-volt/30 bg-volt/10 font-mono text-[11px] text-foreground motion-safe:animate-join"
              >
                <span aria-hidden="true">
                  <MobileIcon symbol={r.emoji} />
                </span>
                <span className="truncate max-w-[7rem]">{r.nickname}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {players.length === 0 ? (
        <p className="m-auto max-w-xs text-center text-sm text-foreground/70">
          Share the Game PIN or the QR code. Players appear here the moment they join.
        </p>
      ) : (
        <>
          <p className="sr-only" role="status" aria-live="polite">
            {playerCountLabel(players.length)}
          </p>
          <div
            data-crowd={stage || undefined}
            className="crew-wall relative flex flex-1 overflow-hidden rounded-xl"
          >
            {stage && <CrewStage />}
            <ul className="relative flex flex-wrap justify-center content-evenly flex-1">
              {visible.map((p) => {
                const look = stage && parseCrew(p.avatarId);
                const activeEmoji = reactions?.[p.id];
                const isCurrentPlayer = p.id === currentPlayerId;
                return (
                  <li
                    key={p.id}
                    style={
                      stage ? { width: 100 / columns + "%", height: 100 / rows + "%" } : undefined
                    }
                    className={`relative flex min-w-0 flex-col items-center gap-1 px-1 pt-4 ${columnClass} ${
                      isCurrentPlayer ? "text-volt" : ""
                    }`}
                  >
                    <div
                      data-seat={p.id}
                      data-look={look ? look.join("") : undefined}
                      data-cheer={Boolean(activeEmoji)}
                      className={stage ? "crew-model" : undefined}
                    >
                      <LobbyBot player={p} cheering={Boolean(activeEmoji)} />
                    </div>
                    <div
                      className={`flex max-w-full items-center justify-center gap-1 ${stage ? "rounded-full bg-black/75 px-2 text-white" : ""}`}
                    >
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
                        <MobileIcon symbol={activeEmoji} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          {pages > 1 && (
            <div className="flex flex-wrap justify-center items-center gap-1 text-sm">
              <button
                type="button"
                className="size-11 text-xl"
                aria-label="Previous group"
                onClick={() => {
                  setPaused(true);
                  setIndex((page + pages - 1) % pages);
                }}
              >
                ‹
              </button>
              <span className="tabular-nums">
                Group {page + 1} / {pages}
              </span>
              <button
                type="button"
                className="size-11 text-xl"
                aria-label="Next group"
                onClick={() => {
                  setPaused(true);
                  setIndex((page + 1) % pages);
                }}
              >
                ›
              </button>
              <button
                type="button"
                className="min-h-11 px-2 text-volt"
                onClick={() => setPaused(!paused)}
              >
                {paused ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                className="min-h-11 px-2 rounded-lg bg-volt/10 text-volt"
                aria-label="Show latest arrivals"
                onClick={() => {
                  setPaused(true);
                  setIndex(pages - 1);
                }}
              >
                Latest
              </button>
            </div>
          )}
          {!host && hiddenCount > 0 && (
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              + {hiddenCount.toLocaleString()} {overflowLabel}
            </p>
          )}
        </>
      )}
    </section>
  );
}
