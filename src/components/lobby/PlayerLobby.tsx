import {DeviceMode} from "../live/DeviceMode"
import { MobileIcon } from "@/components/MobileIcon";
import type { ReactNode } from "react";
import { useState } from "react";
import { Hand, Music2, PartyPopper } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CrewPicker } from "./CrewPicker";
import { LiveCharacter } from "./LiveLobby";
import { CrewStage } from "./CrewStage";
import { parseCrew } from "@/lib/crew";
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
  saveAvatar?: (id: string) => Promise<boolean>;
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
  saveAvatar,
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

  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mine = players.find((p) => p.id === currentPlayerId);
  return (
    <div className="space-y-5">
      <section className="d-player" aria-labelledby="player-lobby-heading">
        <DeviceMode/>
        <h1 id="player-lobby-heading">You're in!</h1>
        <p className="font-bold break-words">{quizTitle}</p>
        {mine && (
          <>
            <div className="d-self crew-wall">
              {parseCrew(mine.avatarId) && <CrewStage />}
              <LiveCharacter player={mine} animate emoji={reactionByPlayer[mine.id]} />
            </div>
            <h2>{mine.nickname}</h2>
            {saveAvatar && (
              <button className="d-outline" onClick={() => setDraft(mine.avatarId ?? "crew1-000")}>
                Edit avatar
              </button>
            )}
          </>
        )}
        <Dialog
          open={draft !== null}
          onOpenChange={(v) => {
            if (!v && !saving) setDraft(null);
          }}
        >
          <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-auto">
            <DialogTitle>Edit avatar</DialogTitle>
            {draft && <CrewPicker value={draft} onChange={setDraft} initialOpen />}
            <button
              disabled={saving}
              className="bg-volt text-black font-bold rounded-lg p-3"
              onClick={async () => {
                if (!draft || !saveAvatar) return;
                setSaving(true);
                try {
                  if (await saveAvatar(draft)) setDraft(null);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving…" : "Save avatar"}
            </button>
          </DialogContent>
        </Dialog>
        <p>
          <span className="text-volt">●</span> {players.length}{" "}
          {players.length === 1 ? "player" : "players"} joined
        </p>
        <p className="d-wait">Waiting for host…</p>
        <div className="d-gestures">
          {(
            [
              ["wave", "Wave", Hand],
              ["dance", "Dance", Music2],
              ["cheer", "Cheer", PartyPopper],
            ] as const
          ).map(([id, label, Icon]) => (
            <button disabled={reactionBusy} key={id} onClick={() => onReact(id)}>
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-white/80">Game PIN {code}</p>
        <p className="text-xs text-white/70">
          The host starts the first round when everyone is ready.
        </p>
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
          {LOBBY_REACTIONS.slice(0, 6).map((reaction) => (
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
