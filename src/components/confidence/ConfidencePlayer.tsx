"use client";

import { useEffect, useState } from "react";
import { computeConfidenceScore, type ConfidenceLevel } from "@/lib/confidence-scoring";

type ConfidencePlayerProps = {
  remainingSec: number;
  confidenceStreak: number;
  submitting: boolean;
  onSubmitConfidence: (confidenceLevel: ConfidenceLevel) => void;
  roundNumber: number;
  totalRounds: number;
};

/**
 * The second step of a Confidence Level answer. The standard QuestionView
 * collects the answer for every question type; this component only asks the
 * player how much risk to attach to that already-staged answer.
 */
export function ConfidencePlayer({
  remainingSec,
  confidenceStreak,
  submitting,
  onSubmitConfidence,
  roundNumber,
  totalRounds,
}: ConfidencePlayerProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const timedOut = remainingSec <= 0;

  useEffect(() => {
    if (!submitting) setIsSubmitting(false);
  }, [submitting]);

  const safeResult = computeConfidenceScore({
    streak: confidenceStreak,
    isCorrect: true,
    confidenceLevel: "safe",
  });
  const confidentResult = computeConfidenceScore({
    streak: confidenceStreak,
    isCorrect: true,
    confidenceLevel: "confident",
  });
  const confidentPenalty = computeConfidenceScore({
    streak: confidenceStreak,
    isCorrect: false,
    confidenceLevel: "confident",
  });
  const locked = submitting || isSubmitting;

  if (submitting) {
    return (
      <div className="text-center py-10 space-y-3 animate-float">
        <div className="inline-flex items-center gap-2 px-3 py-1 border border-volt/40 bg-volt/10">
          <span className="size-2 bg-volt rounded-full animate-pulse" />
          <span className="font-mono text-[10px] uppercase tracking-widest text-volt">
            Submitting…
          </span>
        </div>
        <p className="font-mono text-xs uppercase text-foreground/40">Your answer is locked</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-float">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase text-foreground/60">
          ROUND {roundNumber}/{totalRounds}
        </span>
        <span className="font-mono text-xs uppercase text-foreground/40">
          {Math.max(0, remainingSec)}s left
        </span>
      </div>

      <div className="bg-card border-2 border-cyan-jolt p-6 relative overflow-hidden">
        <div className="absolute -top-8 -right-8 size-32 bg-cyan-jolt/10 blur-3xl pointer-events-none" />
        <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-jolt">
          How confident are you?
        </p>
        <h2 className="mt-1 font-display text-3xl italic uppercase tracking-tight">
          Lock in your answer
        </h2>
      </div>

      <div className="grid gap-4">
        <button
          disabled={timedOut || locked}
          onClick={() => {
            setIsSubmitting(true);
            onSubmitConfidence("safe");
          }}
          className="w-full p-6 border-2 border-volt/40 bg-volt/5 rounded-md flex flex-col items-center gap-3 transition-all hover:border-volt hover:bg-volt/10 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="size-10 bg-volt/20 text-volt grid place-items-center rounded-lg shrink-0">
            <span className="text-[10px] uppercase font-bold tracking-widest">PLAY SAFE</span>
          </div>
          <p className="font-display text-xl italic text-volt">+{safeResult.points}</p>
          <p className="font-mono text-[10px] uppercase text-foreground/50 leading-relaxed text-center">
            Correct: +{safeResult.points} pts · Wrong: 0 pts · Streak resets
          </p>
        </button>

        <button
          disabled={timedOut || locked}
          onClick={() => {
            setIsSubmitting(true);
            onSubmitConfidence("confident");
          }}
          className="w-full p-6 border-2 border-pink-shock/40 bg-pink-shock/5 rounded-md flex flex-col items-center gap-3 transition-all hover:border-pink-shock hover:bg-pink-shock/10 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="size-10 bg-pink-shock/20 text-pink-shock grid place-items-center rounded-lg shrink-0">
            <span className="text-[10px] uppercase font-bold tracking-widest">CONFIDENT</span>
          </div>
          <p className="font-display text-xl italic text-pink-shock">+{confidentResult.points}</p>
          <p className="font-mono text-[10px] uppercase text-foreground/50 leading-relaxed text-center">
            Correct: +{confidentResult.points} pts · Wrong: −{Math.abs(confidentPenalty.points)} pts
            · Streak resets
          </p>
        </button>
      </div>

      <div className="bg-amber-spark/10 border border-amber-spark/30 p-4 rounded-md">
        <p className="font-mono text-[10px] uppercase tracking-widest text-amber-spark">
          Your confidence streak: {confidenceStreak}
        </p>
        <p className="font-mono text-xs text-foreground/60 mt-1">
          A correct answer moves you up a band. A wrong answer resets your confidence streak.
        </p>
      </div>

      {timedOut && (
        <p className="font-mono text-[10px] uppercase text-pink-shock text-center">
          Time expired — answer not submitted
        </p>
      )}
    </div>
  );
}
