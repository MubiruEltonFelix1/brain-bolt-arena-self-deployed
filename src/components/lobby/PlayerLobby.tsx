import { MobileIcon } from "@/components/MobileIcon";
import type { ReactNode } from "react";
import { GameStatusBadge } from "@/components/GameStatusBadge";
import { PlayerWall, type LobbyPlayer } from "@/components/lobby/PlayerWall";
import { lobbyLayout } from "@/lib/lobby-layout";
import {
  LOBBY_REACTIONS,
  type LobbyReactionEvent,
  type LobbyReactionId,
} from "@/lib/lobby-reactions";

type PlayerLobbyProps = {
  /** Shown under the hero for league games (see LeagueGameBanner). */
  leagueBanner?: ReactNode;
  code: string;
  quizTitle: string;
  roundCount: number;
  secondsPerRound: number | null | undefined;
  teamMode: boolean;
  players: readonly LobbyPlayer[];
  currentPlayerId: string;
  reactions: readonly LobbyReactionEvent[];
  reactionBusy: boolean;
  onReact: (id: LobbyReactionId) => void;
};

/**
 * The player-side lobby makes the live room feel populated without pretending
 * that a joined seat is a live-presence signal. The host still starts a normal
 * game manually, so the status intentionally names that instead of showing a
 * made-up countdown.
 */
export function PlayerLobby({
  leagueBanner,
  code,
  quizTitle,
  roundCount,
  secondsPerRound,
  teamMode,
  players,
  currentPlayerId,
  reactions,
  reactionBusy,
  onReact,
}: PlayerLobbyProps) {
  const orderedPlayers = [
    ...players.filter((player) => player.id === currentPlayerId),
    ...players.filter((player) => player.id !== currentPlayerId),
  ];
  const reactionByPlayer: Record<string, string> = {};
  for (const reaction of reactions) {
    reactionByPlayer[reaction.participantId] = reaction.emoji;
  }
  const roundLabel = roundCount === 1 ? "round" : "rounds";
  const timeLabel = secondsPerRound && secondsPerRound > 0 ? "each round" : "timed rounds";

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="player-lobby-heading"
        className="relative overflow-hidden border-2 border-volt bg-card p-6 text-center"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 size-44 rounded-full bg-volt/10 blur-3xl"
        />
        <div className="relative space-y-3">
          <div className="flex items-center justify-center gap-2">
            <GameStatusBadge status="lobby" />
            <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Game PIN {code}
            </span>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-volt">
              You&apos;re in
            </p>
            <h1
              id="player-lobby-heading"
              className="mt-2 font-display text-4xl italic uppercase leading-none sm:text-5xl"
            >
              {quizTitle}
            </h1>
          </div>
          <p className="text-sm text-foreground/65">
            The host starts the first round when everyone is ready.
          </p>
        </div>
      </section>

      {leagueBanner}

      <section
        aria-labelledby="player-lobby-details-heading"
        className="border border-border bg-card p-4"
      >
        <h2
          id="player-lobby-details-heading"
          className="font-mono text-[10px] uppercase tracking-widest text-foreground/50"
        >
          About this game
        </h2>
        <div className="mt-3 grid grid-cols-3 divide-x divide-border text-center">
          <div className="px-2">
            <p className="font-display text-xl italic text-volt">{roundCount}</p>
            <p className="font-mono text-[9px] uppercase tracking-wider text-foreground/50">
              {roundLabel}
            </p>
          </div>
          <div className="px-2">
            <p className="font-display text-xl italic text-cyan-jolt">
              {secondsPerRound && secondsPerRound > 0 ? `${secondsPerRound}s` : "—"}
            </p>
            <p className="font-mono text-[9px] uppercase tracking-wider text-foreground/50">
              {timeLabel}
            </p>
          </div>
          <div className="px-2">
            <p className="font-display text-xl italic text-amber-spark">
              {teamMode ? "Teams" : "Solo"}
            </p>
            <p className="font-mono text-[9px] uppercase tracking-wider text-foreground/50">
              {teamMode ? "Shared score" : "Your score"}
            </p>
          </div>
        </div>
      </section>

      <PlayerWall
        players={orderedPlayers}
        layout={lobbyLayout(390)}
        currentPlayerId={currentPlayerId}
        reactions={reactionByPlayer}
        reactionFeed={reactions}
        overflowLabel="more players joined"
      />

      <section
        aria-labelledby="lobby-reactions-heading"
        className="border border-border bg-card p-4 text-center"
      >
        <h2
          id="lobby-reactions-heading"
          className="font-mono text-[10px] uppercase tracking-widest text-foreground/50"
        >
          Hype the lobby
        </h2>
        <p className="mt-1 text-xs text-foreground/60">Let the room know you&apos;re ready.</p>
        <div className="mt-3 grid grid-cols-6 gap-2">
          {LOBBY_REACTIONS.map((reaction) => (
            <button
              key={reaction.id}
              type="button"
              disabled={reactionBusy}
              onClick={() => onReact(reaction.id)}
              title={reaction.label}
              aria-label={`React ${reaction.label}`}
              className="min-h-11 border border-border bg-background/60 text-xl transition-all hover:border-volt active:scale-90 disabled:opacity-60"
            >
              <MobileIcon symbol={reaction.emoji} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
