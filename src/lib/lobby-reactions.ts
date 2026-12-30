export const LOBBY_REACTIONS = [
  { id: "fire", emoji: "🔥", label: "Hype" },
  { id: "bolt", emoji: "⚡", label: "Charged" },
  { id: "clap", emoji: "👏", label: "Clap" },
  { id: "brain", emoji: "🧠", label: "Big Brain" },
  { id: "party", emoji: "🎉", label: "Party" },
  { id: "eyes", emoji: "👀", label: "Ready" },
  { id: "wave", label: "Wave", emoji: "👋" },
  { id: "dance", label: "Dance", emoji: "♫" },
  { id: "cheer", label: "Cheer", emoji: "🎊" },
] as const;

export type LobbyReactionId = (typeof LOBBY_REACTIONS)[number]["id"];

export type LobbyReactionEvent = {
  key: string;
  participantId: string;
  nickname: string;
  reactionId: LobbyReactionId;
  emoji: string;
};

const BY_ID = new Map<string, (typeof LOBBY_REACTIONS)[number]>(
  LOBBY_REACTIONS.map((r) => [r.id, r]),
);

export function getLobbyReaction(id: string | null | undefined) {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}
