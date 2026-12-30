import {Stamps} from "../live/Moments";
import { VictoryPhoto } from "./VictoryPhoto";
import { Medal } from "lucide-react";
import "./Live.css";
import { Trophy, Zap } from "lucide-react";
import { Confetti } from "@/components/Confetti";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { crewImage, parseCrew } from "@/lib/crew";
import type { PodiumEntry } from "@/lib/result-presentation";
import { CrewStage } from "./CrewStage";
import "./IslandFinale.css";

type LaunchProps = {
  kind?:string;
  seconds: number;
  go: boolean;
  progress: number;
  rounds?: number;
  label: string;
  description: string;
  doublePoints?: boolean;
  question?: string;
  ready?: number;
  total?: number;
  avatarId?: string | null;
  paused?: boolean;
};
export function IslandLaunch({
  kind,
  seconds,
  go,
  progress,
  rounds,
  label,
  description,
  doublePoints,
  question,
  ready,
  total,
  avatarId,
  paused,
}: LaunchProps) {
  const cue = go ? "GO" : seconds > 3 ? "Ready" : String(seconds);
  return (
    <section className="bolt-launch" aria-label="Game countdown" data-paused={paused}>
      <div className="launch-meta">
        <span>Question 1{rounds ? " of " + rounds : ""}</span>
        {doublePoints && <b>Double points</b>}
        {!!total && (
          <span>
            {ready ?? 0} / {total} ready
          </span>
        )}
      </div>
      <div className="launch-scene">
        <img src={crewImage(avatarId) ?? crewImage("crew1-000")!} alt="" />
        <div className="launch-clock">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="55" stroke="#ffffff25" />
            <circle
              cx="60"
              cy="60"
              r="55"
              stroke="var(--volt)"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - progress}
            />
          </svg>
          <div role="status" aria-live="polite">
            <strong key={cue} data-wide={cue.length > 1}>
              {cue}
            </strong>
          </div>
        </div>
        <img src={crewImage("crew1-101")!} alt="" />
      </div>
      {kind && <Stamps kind={kind}/>}
      <h2>{label}</h2>
      <p>{description}</p>
      {question && <h3>{question}</h3>}
      {paused && <b className="launch-paused">Paused</b>}
    </section>
  );
}

type Props = { players: readonly PodiumEntry[]; host?: boolean; myId?: string };
export function IslandPodium({ players, host = false, myId }: Props) {
  const winners = players.filter((p) => p.rank >= 1 && p.rank <= 3);
  if (!winners.length) return null;
  // Keep tied players together. Only swap the first two for the classic 2–1–3 arrangement.
  const trio = winners.length === 3 && winners.every((p, i) => p.rank === i + 1);
  const order = trio ? [winners[1], winners[0], winners[2]] : winners;
  const stage = host && order.length <= 3 && order.some((p) => parseCrew(p.avatarId));
  return (
    <div className="bolt-podium crew-wall" data-host={host} aria-label="Victory podium">
      {stage && <CrewStage />}
      <div className="victory-heading">
        <Trophy size={20} aria-hidden />{" "}
        {winners.filter((p) => p.rank === 1).length > 1 ? "Co-champions" : "Final standings"}
      </div>
      <div className="victory-places">
        {order.map((p) => {
          const image = crewImage(p.avatarId);
          return (
            <div key={p.id} className="victory-place" data-rank={p.rank} data-self={myId === p.id}>
              <div
                className="victory-character"
                data-look={stage ? parseCrew(p.avatarId)?.join("") : undefined}
                data-seat={p.id}
                data-cheer="true"
              >
                {image ? (
                  <img src={image} alt="" />
                ) : (
                  <PlayerAvatar avatarId={p.avatarId} seed={p.id} size={68} />
                )}
              </div>
              <div className="victory-step">
                <Medal className="inline-block mr-1" aria-hidden />
                <strong>#{p.rank}</strong>
                <b title={p.nickname}>{p.nickname}</b>
                <span>
                  <Zap size={14} fill="currentColor" aria-hidden />
                  {p.score.toLocaleString()}
                </span>
                {myId === p.id && <small>You</small>}
              </div>
            </div>
          );
        })}
      </div>
      {host && <VictoryPhoto players={order} />}
      {host && <Confetti loop={false} className="victory-confetti" />}
    </div>
  );
}
