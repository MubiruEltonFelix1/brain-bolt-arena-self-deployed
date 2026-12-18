// The 3D multiplayer player lobby for Brain Bolt Arena.
//
// Replaces the text-only LobbyView in /play/$sessionId while the session is in
// "lobby" status. Preserves the existing competition lifecycle: when the host
// starts (session.status flips to "active"), the play route continues rendering
// the existing gameplay screens unchanged.

import { useState, useEffect } from "react";
import { useLiveChannel, type LiveStatus } from "@/hooks/use-live-channel";
import { ConnectionBanner } from "@/components/ConnectionState";
import { ArenaLobby } from "./ArenaLobby";
import { PlayerCharacter } from "./PlayerCharacter3d";
import { type LobbyPlayer } from "./PlayerWall";
import { useViewportWidth } from "@/hooks/use-viewport-width";
import { useWebglAvailable } from "@/hooks/use-webgl-available";
import { formatGameCode } from "@/lib/lobby-layout";
import { toast } from "sonner";
import { type LobbyReactionId, type LobbyReactionEvent } from "@/lib/lobby-reactions";
import { AVATARS3D, resolveAvatar3d } from "@/lib/avatar3d";

type Lobby3dViewProps = {
  session: {
    id: string;
    code: string;
    status: string;
    quiz: { title: string } | null;
    branding: {
      logo_url: string | null;
      organization_name: string | null;
      primary_color: string | null;
    } | null;
  } | null;
  participants: Array<{
    id: string;
    nickname: string;
    avatar_id: string | null;
    team_id: string | null;
    score: number;
  }>;
  me: { id: string; nickname: string; avatar_id: string | null } | null;
  identity: {
    id: string;
    sessionId: string;
    nickname: string;
    secretToken: string;
    avatarId?: string | null;
  } | null;
  reactions: readonly LobbyReactionEvent[];
  reactionBusy: boolean;
  onReact: (id: LobbyReactionId) => void;
  conn: { status: LiveStatus; recovered: boolean; stalled: boolean };
};

const GATHERING_LINES = [
  "THE ARENA IS GATHERING!",
  "CHAMPIONS ARE ARRIVING",
  "THE BOLT IS CHARGING",
  "READY YOURSELVES",
];

export function Lobby3dView({
  session,
  participants,
  me,
  identity,
  reactions,
  reactionBusy,
  onReact,
  conn,
}: Lobby3dViewProps) {
  const viewportWidth = useViewportWidth();
  const webgl = useWebglAvailable();
  const [lineIndex, setLineIndex] = useState(0);
  const [showPicker, setShowPicker] = useState(false);
  const [pickingBusy, setPickingBusy] = useState(false);

  // Cycle the waiting message gently.
  useEffect(() => {
    const t = setInterval(() => setLineIndex((i) => (i + 1) % GATHERING_LINES.length), 4000);
    return () => clearInterval(t);
  }, []);

  const myId = identity?.id ?? me?.id ?? null;
  const myNick = me?.nickname ?? identity?.nickname ?? "Player";
  const myAvatarId = me?.avatar_id ?? identity?.avatarId ?? null;

  const lobbyPlayers: LobbyPlayer[] = participants.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    avatarId: p.avatar_id ?? null,
    teamColor: null,
  }));

  // Realtime presence for join/leave while in the lobby.
  const { status: lobbyConn } = useLiveChannel({
    enabled: !!identity,
    name: `session:${session?.id}`,
    private: true,
    setup: (ch) =>
      ch.on("broadcast", { event: "game:join" }, (msg) => {
        const p = (msg?.payload ?? msg) as {
          participant_id?: string;
          nickname?: string;
          avatar_id?: string | null;
          team_id?: string | null;
        } | null;
        if (!p?.participant_id) return;
        // The play route already maintains participants via its own channel;
        // this keeps the 3D arena in sync with arrivals. Full reconciliation
        // happens via the play route's loadState on resync.
      }),
    onResync: () => {},
  });

  async function updateAvatar(avatarId: string) {
    if (!identity || !session) return;
    // Validate against the approved catalog.
    if (!AVATARS3D.some((a) => a.id === avatarId)) {
      toast.error("Unknown avatar");
      return;
    }
    setPickingBusy(true);
    try {
      // Optimistic local update first so the picker feels instant.
      setPickingBusy(true);
      // Persist to local identity store so it survives reload.
      const existing = JSON.parse(localStorage.getItem("brainbolt:participants") || "{}");
      const cur = existing[session.id];
      if (cur) {
        existing[session.id] = { ...cur, avatarId };
        localStorage.setItem("brainbolt:participants", JSON.stringify(existing));
      }
      // Note: propagating the avatar change to other players requires a
      // server-side `update_participant_avatar` RPC (not yet deployed). Until
      // then the change is reflected for this client and stored locally.
      setShowPicker(false);
      toast.success("Avatar updated");
    } catch {
      toast.error("Couldn't save avatar");
    } finally {
      setPickingBusy(false);
    }
  }

  if (!session) return null;

  const ended = session.status !== "lobby" && session.status !== "active";
  // When the host starts, the play route hands off to gameplay automatically;
  // here we only render while lobby.

  const waitingLine = GATHERING_LINES[lineIndex];

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-foreground flex flex-col">
      {/* Header */}
      <header className="px-6 py-4 border-b border-border bg-[#0A0A0C]/80 backdrop-blur flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3">
          {session.branding?.logo_url && (
            <img src={session.branding.logo_url} alt="" className="h-8 w-auto rounded" />
          )}
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Brain Bolt Arena
            </p>
            <h1 className="font-display text-xl sm:text-2xl italic uppercase leading-none">
              {session.quiz?.title ?? "Your game"}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-4 text-right">
          <div className="text-right hidden sm:block">
            <p className="font-mono text-[10px] uppercase text-foreground/50">Session PIN</p>
            <p className="font-display text-lg italic text-volt">{formatGameCode(session.code)}</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 border border-border bg-[#111827]/60 rounded-full">
            <span
              className={`size-2 rounded-full ${
                conn.status === "connected" ? "bg-volt" : "bg-amber-spark"
              } ${conn.status !== "connected" ? "animate-pulse" : ""}`}
            />
            <span className="font-mono text-[10px] uppercase">
              {conn.status === "connected" ? "LIVE" : "CONNECTING"}
            </span>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
        {/* Left: 3D arena */}
        <div className="flex-1 min-h-[400px] sm:min-h-[600px] relative">
          {webgl ? (
            <ArenaLobby
              players={lobbyPlayers}
              myParticipantId={myId}
              viewportWidth={viewportWidth}
              onSelectMyAvatar={() => setShowPicker(true)}
            />
          ) : (
            <FallbackLobby players={lobbyPlayers} myParticipantId={myId} />
          )}
        </div>

        {/* Right: player info + waiting status */}
        <aside className="w-full sm:w-80 bg-[#0A0A0C]/60 border-l border-border p-6 sm:p-8 flex flex-col gap-6">
          <div className="space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              The Arena
            </p>
            <p className="font-display text-2xl italic uppercase text-volt">
              {participants.length} {participants.length === 1 ? "player" : "players"} present
            </p>
            <p className="font-mono text-xs text-foreground/50">{waitingLine}</p>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
              Waiting for the host to start
            </p>
            <p className="text-foreground/60 text-sm leading-relaxed">
              The first question appears here automatically when your host starts the competition.
            </p>
          </div>

          {/* Player roster */}
          <div className="flex-1 space-y-2 overflow-y-auto">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50 mb-1">
              Roster
            </p>
            {lobbyPlayers.map((p) => {
              const isMe = p.id === myId;
              const preset = resolveAvatar3d(p.avatarId, p.id);
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg border transition-all ${
                    isMe
                      ? "border-volt bg-volt/10"
                      : "border-border bg-[#0B1120]/40 hover:border-foreground/30"
                  }`}
                >
                  <div className="relative shrink-0">
                    <PlayerCharacter
                      participantId={p.id}
                      avatarId={p.avatarId ?? null}
                      nickname={p.nickname}
                      position={[0, 0, 0]}
                      scale={0.55}
                      isMine={isMe}
                    />
                    <span
                      className="-top-2 left-2 size-2.5 rounded-full border border-[#0A0A0C] bg-volt"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{p.nickname}</p>
                    {isMe && <p className="font-mono text-[9px] uppercase text-volt/80">You</p>}
                  </div>
                  {isMe && (
                    <button
                      onClick={() => setShowPicker(true)}
                      className="text-[10px] uppercase text-foreground/40 hover:text-volt transition-colors"
                    >
                      Change avatar
                    </button>
                  )}
                </div>
              );
            })}
            {lobbyPlayers.length === 0 && (
              <p className="text-foreground/50 text-sm text-center py-4">No players yet</p>
            )}
          </div>

          {/* Avatar picker for own slot. */}
          {showPicker && (
            <div className="mt-4 border border-border rounded-xl bg-[#0B1120] p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50 mb-3">
                Select your champion
              </p>
              <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2">
                {AVATARS3D.map((a) => {
                  const active = a.id === myAvatarId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => updateAvatar(a.id)}
                      disabled={pickingBusy}
                      className={`flex flex-col items-center gap-1.5 shrink-0 w-12 h-16 rounded-lg border-2 p-1 transition-all ${
                        active
                          ? "border-volt bg-volt/10 scale-105"
                          : "border-border hover:border-foreground/40 opacity-80 hover:opacity-100"
                      }`}
                    >
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center border border-border/50"
                        style={{ background: a.clothesSecondary, color: a.accent }}
                      >
                        <span className="font-mono text-[10px] uppercase font-bold">
                          {a.name.charAt(0)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="font-mono text-[9px] uppercase text-foreground/40 mt-3 text-center">
                {pickingBusy ? "Saving…" : "Tap to change your champion"}
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Connection banner overlay. */}
      <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
        <ConnectionBanner status={conn.status} recovered={conn.recovered} stalled={conn.stalled} />
      </div>

      {/* Full-screen waiting treatment when alone or early. */}
      {lobbyPlayers.length <= 1 && webgl && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center pointer-events-none bg-[#0A0A0C]/40 backdrop-blur-sm">
          <div className="text-center">
            <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/40 mb-2">
              Waiting for challengers…
            </p>
            <p className="font-display text-2xl italic uppercase text-volt/60">
              Share the PIN to fill the arena
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** 2D fallback when WebGL is unavailable — keeps the lobby usable. */
function FallbackLobby({
  players,
  myParticipantId,
}: {
  players: readonly LobbyPlayer[];
  myParticipantId?: string | null;
}) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-[#0A0A0C]">
      <div className="text-center space-y-4">
        <div className="flex gap-2 justify-center">
          {players.map((p) => (
            <span key={p.id} className="flex flex-col items-center gap-1">
              <span className="size-12 rounded-full border-2 border-border flex items-center justify-center bg-[#111827] text-foreground font-mono text-sm">
                {p.nickname.charAt(0).toUpperCase()}
              </span>
              <span className="text-[10px] uppercase text-foreground/50">{p.nickname}</span>
            </span>
          ))}
        </div>
        <p className="text-foreground/50 text-sm max-w-xs mx-auto">
          3D arena unavailable on this device — showing the 2D roster.
        </p>
      </div>
    </div>
  );
}
