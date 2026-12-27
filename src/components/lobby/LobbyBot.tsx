import { crewImage } from "@/lib/crew";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import type { LobbyPlayer } from "./PlayerWall";
import "./LobbyBot.css";

const colors = ["#c4fa54", "#55e5ff", "#ff93c3", "#ffbe53", "#ba9cff"];

export function LobbyBot({ player, cheering }: { player: LobbyPlayer; cheering: boolean }) {
  const seed = Array.from(player.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const delay = `-${(seed % 23) / 10}s`;
  const image = crewImage(player.avatarId);
  if (image)
    return (
      <img
        aria-hidden="true"
        src={image}
        alt=""
        style={{ animationDelay: cheering ? "0s" : delay }}
        className={`size-20 ${cheering ? "lobby-cheer" : "lobby-idle"}`}
      />
    );
  return (
    <div
      aria-hidden="true"
      className="relative h-20 w-20"
      style={{ color: player.teamColor || colors[seed % colors.length] }}
    >
      <div className="absolute inset-x-2 bottom-0 h-2 rounded-[50%] bg-current opacity-25" />
      <div
        className={cheering ? "lobby-cheer" : "lobby-idle"}
        style={{ animationDelay: cheering ? "0s" : delay }}
      >
        <svg
          viewBox="0 0 80 80"
          className="w-full"
          fill="currentColor"
          stroke="#121426"
          strokeWidth="2.5"
          strokeLinejoin="round"
        >
          <rect x="22" y="63" width="16" height="12" rx="5" />
          <rect x="42" y="63" width="16" height="12" rx="5" />
          <g className="lobby-wave" style={{ animationDelay: delay }}>
            <path d="M27 54L12 44" strokeWidth="7" />
            <circle cx="11" cy="42" r="8" />
          </g>
          <path d="M54 54L66 60" strokeWidth="7" />
          <circle cx="67" cy="61" r="8" />
          <rect x="23" y="39" width="34" height="28" rx="10" />
          <path fill="#121426" stroke="none" d="M40 50h7l-5 6h4l-10 9 3-7h-5z" />
          <circle cx="40" cy="26" r="24" />
        </svg>
        <PlayerAvatar
          avatarId={player.avatarId}
          seed={player.id}
          size={40}
          className="absolute left-5 top-1.5"
        />
      </div>
    </div>
  );
}
