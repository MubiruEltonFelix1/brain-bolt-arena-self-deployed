import type { ShareResultData } from "../ShareResultCard";
import { PlayerAvatar } from "../PlayerAvatar";
import "./Show.css";

export function Ticket({
  data,
  innerRef,
  place,
}: {
  data: ShareResultData;
  innerRef: React.MutableRefObject<HTMLDivElement | null>;
  place: number | null;
}) {
  const score = data.score?.toLocaleString() ?? "—";
  return (
    <div ref={innerRef} className="bolt-ticket">
      <header>
        <strong>BRAINBOLT</strong>
        <span>LIVE / FINAL</span>
      </header>
      <h2>{data.quizTitle || "Live quiz"}</h2>
      <div className="ticket-stripe" />
      <div className="ticket-rank">
        <small>FINISH</small>
        <b style={{ fontSize: (place ?? 0) > 99 ? 155 : 205 }}>{place ? "#" + place : "—"}</b>
        {place && data.totalPlayers ? "of " + data.totalPlayers + " players" : ""}
      </div>
      <div className="ticket-face">
        <PlayerAvatar avatarId={data.hosted?.avatar} seed={data.nickname} size={430} />
      </div>
      <div className="ticket-stub">
        <strong>{data.nickname}</strong>
        <div>
          <b style={{ fontSize: score.length > 8 ? 104 : 142 }}>{score}</b> PTS
        </div>
        <footer>
          <span>
            {data.hosted?.known && data.totalQuestions
              ? data.correct + "/" + data.totalQuestions + " right"
              : "Live quiz"}
          </span>
          {data.hosted?.streak && <span>{data.longestStreak} best streak</span>}
          <span>brainboltarena.online</span>
        </footer>
      </div>
    </div>
  );
}
