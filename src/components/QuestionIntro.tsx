import "./live/Reading.css";
import { Stamps } from "./live/Moments";
import { useEffect } from "react";
import { getQuestionMeta } from "@/lib/question-meta";
import { playSound, haptic } from "@/lib/sound";

type Props = {
  active?: boolean;
  remainingSec?: number;
  answerProgress?: number;
  silent?: boolean;
  questionType: string;
  progress: number;
  roundNumber?: number;
  totalRounds?: number;
  variant?: "host" | "player";
  questionText?: string;
  doublePoints?: boolean;
  playersReady?: number;
  playersTotal?: number;
  /** Server-timeline countdown (seconds left in the intro window). */
  avatarId?: string | null;
  paused?: boolean;
  introCountdown?: number;
  /** True during the final ~350ms — render GO. */
  showIntroGo?: boolean;
};

export function QuestionIntro({
  questionType,
  progress,
  roundNumber,
  totalRounds,
  variant = "player",
  questionText,
  doublePoints,
  playersReady,
  playersTotal,
  active = false,
  remainingSec,
  answerProgress,
  silent = false,
  paused,
  introCountdown,
  showIntroGo,
}: Props) {
  const meta = getQuestionMeta(questionType);
  const clampedProgress = Math.max(0, Math.min(1, progress));

  // Game-show tick on the last three countdown numerals (player variant only).
  useEffect(() => {
    if (variant !== "player" || active || paused || silent) return;
    if (showIntroGo) {
      playSound("go");
      return;
    }
    if (introCountdown !== undefined && introCountdown >= 1 && introCountdown <= 3) {
      playSound("tick");
      haptic(10);
    }
  }, [variant, introCountdown, showIntroGo, active, paused, silent]);

  const ratio = active ? Math.max(0, Math.min(1, answerProgress ?? 1)) : 1 - clampedProgress;
  return (
    <section className={"bb-reading " + variant} data-open={active} data-paused={paused}>
      <div className="bb-reading-meta">
        <b>
          {roundNumber === totalRounds && roundNumber
            ? "Final question"
            : "Question " + roundNumber}{" "}
          / {totalRounds}
        </b>
        {doublePoints && <b className="text-amber-spark">Double points</b>}
        {variant === "host" && !!playersTotal && (
          <span>
            {playersReady ?? 0}/{playersTotal} ready
          </span>
        )}
      </div>
      <div className="bb-reading-copy">
        <div className="bb-kind" title={meta.description}>
          <Stamps kind={questionType} />
          {meta.label}
        </div>
        <h2>{questionText}</h2>
      </div>
      <div className="bb-read-clock">
        <span role="timer">
          {paused
            ? "Paused"
            : active
              ? remainingSec + "s left"
              : showIntroGo
                ? "Go!"
                : "Answers unlock in " + (introCountdown ?? 4) + "s"}
        </span>
        <div>
          <i style={{ transform: "scaleX(" + ratio + ")" }} />
        </div>
      </div>
    </section>
  );
}
