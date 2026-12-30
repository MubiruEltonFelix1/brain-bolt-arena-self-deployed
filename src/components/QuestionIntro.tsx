import { IslandLaunch } from "./lobby/IslandFinale";
import { Stamps } from "./live/Moments";
import { useEffect } from "react";
import { getQuestionMeta } from "@/lib/question-meta";
import { playSound, haptic } from "@/lib/sound";

type Props = {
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
  avatarId,
  paused,
  introCountdown,
  showIntroGo,
}: Props) {
  const meta = getQuestionMeta(questionType);
  const clampedProgress = Math.max(0, Math.min(1, progress));

  // Game-show tick on the last three countdown numerals (player variant only).
  useEffect(() => {
    if (variant !== "player") return;
    if (showIntroGo) {
      playSound("go");
      return;
    }
    if (introCountdown !== undefined && introCountdown >= 1 && introCountdown <= 3) {
      playSound("tick");
      haptic(10);
    }
  }, [variant, introCountdown, showIntroGo]);

  if (roundNumber === 1 && introCountdown !== undefined) {
    return (
      <IslandLaunch
        seconds={introCountdown}
        go={!!showIntroGo}
        progress={clampedProgress}
        rounds={totalRounds}
        doublePoints={doublePoints}
        label={meta.label}
        description={meta.description}
        kind={questionType}
        question={questionText}
        ready={playersReady}
        total={playersTotal}
        avatarId={avatarId}
        paused={paused}
      />
    );
  }

  return (
    <div className={paused ? "bb-intro bb-frozen" : "bb-intro"}>
      <p className="font-mono uppercase text-sm text-volt">
        {roundNumber === totalRounds && roundNumber
          ? "Final question"
          : "Question " + roundNumber + " of " + totalRounds}{" "}
        {doublePoints && <b className="text-amber-spark"> · Double points</b>}
      </p>
      <Stamps kind={questionType} />
      <h2>{meta.label}</h2>
      <p className="text-sm text-white/75">
        {meta.tagline} · {meta.description}
      </p>
      {questionText && <p className="max-w-3xl text-xl sm:text-3xl font-bold">{questionText}</p>}
      {variant === "host" && !!playersTotal && (
        <p>
          {playersReady ?? 0} / {playersTotal} ready
        </p>
      )}
      <div className="cue" role="status">
        {paused ? "Paused" : "Answers in"}
        <b>{showIntroGo ? "GO" : Math.min(3, introCountdown ?? 3)}</b>
      </div>
      <div className="h-1 bg-white/15 w-full max-w-sm rounded-full">
        <div className="h-full bg-volt" style={{ width: clampedProgress * 100 + "%" }} />
      </div>
    </div>
  );
}
