import {Story} from "../live/Moments";
import { type CSSProperties } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import "./Live.css";

type Row = { id: string; nickname: string; avatar_id: string | null; score: number; rank: number };
export function LiveBoard({
  participants,
  open,
  onOpenChange,
  prevRanks,
  onNext,
  isLast,
  busy,
}: {
  participants: Row[];
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  prevRanks: Map<string, number>;
  onNext: () => void;
  isLast: boolean;
  busy: boolean;
}) {
  const board = (
    <div className="live-world live-board">
      <h2 className="text-center font-black text-3xl">Leaderboard</h2>
      {participants.slice(0, 5).map((p, i) => {
        const rank = p.rank;
        const prev = prevRanks.get(p.id);
        const diff = prev ? prev - rank : 0;
        return (
          <div
            key={p.id}
            className="d-standing"
            style={
              {
                animationDelay: i * 65 + "ms",
                "--from": Math.max(-4, Math.min(4, diff)) * 60 + "px",
              } as CSSProperties
            }
          >
            <span className="w-6 font-bold">{String(rank).padStart(2, "0")}</span>
            <PlayerAvatar avatarId={p.avatar_id} seed={p.id} size={46} />
            <span className="font-bold grow truncate">{p.nickname}</span>
            {diff !== 0 && prev !== undefined && (
              <span className={`font-bold text-sm ${diff > 0 ? "text-volt" : "text-pink-shock"}`}>
                {diff > 0 ? `▲${diff}` : `▼${Math.abs(diff)}`}
              </span>
            )}
            <span className="font-black">{p.score.toLocaleString()}</span>
          </div>
        );
      })}
      <Story rows={participants} before={prevRanks}/>
    </div>
  );
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        {open===undefined&&<DialogTrigger className="d-outline w-full">Present leaderboard</DialogTrigger>}
        <DialogContent aria-describedby={undefined} className="live-world d-board-full">
          <DialogTitle className="sr-only">Leaderboard</DialogTitle>
          {board}
          <button className="d-start mx-auto" disabled={busy} onClick={onNext}>
            {isLast ? "Finish game" : "Next question"} →
          </button>
        </DialogContent>
      </Dialog>
      {open===undefined&&board}
    </>
  );
}
