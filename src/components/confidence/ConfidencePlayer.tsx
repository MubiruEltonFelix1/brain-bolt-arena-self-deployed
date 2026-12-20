"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playSound, haptic } from "@/lib/sound";
import {
  computeConfidenceScore,
  confidenceLevelLabel,
  confidenceRiskLine,
  type ConfidenceLevel,
} from "@/lib/confidence-scoring";

type ConfidencePlayerProps = {
  question: {
    id: string;
    text: string;
    options: string[];
    question_type: string;
    image_url: string | null;
    double_points: boolean;
  };
  shuffledOptionIdx: number[];
  remainingSec: number;
  remainingMs: number;
  totalMs: number;
  streak: number;
  confidenceStreak: number;
  onSelectAnswer: (index: number) => void;
  onSubmitConfidence: (confidenceLevel: ConfidenceLevel) => void;
  confidenceStage: "answer" | "confidence" | null;
  roundNumber: number;
  totalRounds: number;
};

const COLORS = ["volt", "pink-shock", "cyan-jolt", "amber-spark"] as const;

export function ConfidencePlayer({
  question,
  shuffledOptionIdx,
  remainingSec,
  remainingMs,
  totalMs,
  streak,
  confidenceStreak,
  onSelectAnswer,
  onSubmitConfidence,
  confidenceStage,
  roundNumber,
  totalRounds,
}: ConfidencePlayerProps) {
  const isTrueFalse = question.question_type === "true_false";
  const timedOut = remainingMs <= 0;
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A fast host transition can update this component in place. Clear its local
  // selection and lock so the next question always starts interactive.
  useEffect(() => {
    setSelectedIndex(null);
    setSubmitting(false);
  }, [question.id]);

  // Pre-compute the points for each confidence level at the current streak,
  // so the player sees the exact consequence before submitting.
  const safeResult = computeConfidenceScore({
    streak: confidenceStreak,
    isCorrect: true, // points for correct safe answer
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

  const selectAnswer = useCallback(
    (originalIndex: number) => {
      if (timedOut || submitting || selectedIndex !== null) return;
      setSelectedIndex(originalIndex);
      onSelectAnswer(originalIndex);
    },
    [timedOut, submitting, selectedIndex, onSelectAnswer],
  );

  // Desktop keyboard shortcuts: 1-6 / A-F for options.
  useEffect(() => {
    if (confidenceStage !== "answer" || timedOut) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const digit = /^[1-6]$/.test(key) ? parseInt(key, 10) - 1 : -1;
      const letter = /^[a-f]$/.test(key) ? key.charCodeAt(0) - 97 : -1;
      const displayIdx = digit >= 0 ? digit : letter;
      if (displayIdx >= 0 && displayIdx < shuffledOptionIdx.length) {
        e.preventDefault();
        const originalIndex = shuffledOptionIdx[displayIdx];
        setSelectedIndex(originalIndex);
        onSelectAnswer(originalIndex);
        haptic(15);
        playSound("select");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confidenceStage, timedOut, shuffledOptionIdx, onSelectAnswer]);

  const isAnswering = confidenceStage === "answer";
  const isChoosingConfidence = confidenceStage === "confidence";
  const hasSelected = selectedIndex !== null;

  const letterFor = (displayIdx: number) =>
    ["A", "B", "C", "D", "E", "F"][displayIdx] ?? String(displayIdx + 1);

  const confidentSign = confidentResult.points >= 0 ? "+" : "";
  const confidentWrongSign = confidentPenalty.points < 0 ? " −" : "";

  return (
    <div className="space-y-6 animate-float">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase text-foreground/60">
          ROUND {roundNumber}/{totalRounds}
        </span>
        {confidenceStreak >= 2 && (
          <span className="font-mono text-xs uppercase text-amber-spark">
            🔥 CONFIDENCE x{confidenceStreak}
          </span>
        )}
      </div>

      {/* Timer card */}
      <div className="bg-card border border-border p-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 h-1 bg-volt/20 w-full" />
        <div
          className="absolute top-0 left-0 h-1 bg-volt"
          style={{
            width: `${Math.max(0, (remainingMs / totalMs) * 100)}%`,
            transition: "width 200ms linear",
          }}
        />
        <div className="flex justify-between items-start gap-4 pt-2">
          <p className="text-xl font-bold leading-tight">{question.text}</p>
          <div
            role="timer"
            aria-label={`${Math.max(0, remainingSec)} seconds remaining`}
            className="size-12 shrink-0 border-2 border-volt rounded-full grid place-items-center font-display text-2xl text-volt"
          >
            <span aria-hidden="true">{String(Math.max(0, remainingSec)).padStart(2, "0")}</span>
          </div>
        </div>
      </div>

      {question.image_url && (
        <div className="bg-card border border-border overflow-hidden">
          <img
            src={question.image_url}
            alt={`Illustration for the question: ${question.text}`}
            className="w-full max-h-72 object-contain bg-background"
          />
        </div>
      )}

      {/* --- Screen 1: Answer Selection --- */}
      {isAnswering && (
        <div className="space-y-4">
          <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">
            Select your answer
          </p>
          {isTrueFalse ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                disabled={timedOut || hasSelected || submitting}
                onClick={() => selectAnswer(0)}
                className={`w-full p-6 border-2 rounded-md text-left flex items-center gap-4 transition-all ${
                  hasSelected && selectedIndex === 0
                    ? "border-volt bg-volt/20 text-volt"
                    : "border-border bg-card hover:border-volt"
                }`}
              >
                <div className="size-8 grid place-items-center text-xs font-bold shrink-0 bg-volt/10 text-volt">
                  A
                </div>
                <span className="font-medium">TRUE</span>
              </button>
              <button
                disabled={timedOut || hasSelected || submitting}
                onClick={() => selectAnswer(1)}
                className={`w-full p-6 border-2 rounded-md text-left flex items-center gap-4 transition-all ${
                  hasSelected && selectedIndex === 1
                    ? "border-pink-shock bg-pink-shock/20 text-pink-shock"
                    : "border-border bg-card hover:border-pink-shock"
                }`}
              >
                <div className="size-8 grid place-items-center text-xs font-bold shrink-0 bg-pink-shock/10 text-pink-shock">
                  B
                </div>
                <span className="font-medium">FALSE</span>
              </button>
            </div>
          ) : (
            <div className="grid gap-3">
              {shuffledOptionIdx.map((originalIdx, displayIdx) => {
                const color = COLORS[displayIdx % COLORS.length];
                const letter = letterFor(displayIdx);
                return (
                  <button
                    key={originalIdx}
                    disabled={timedOut || hasSelected || submitting}
                    onClick={() => selectAnswer(originalIdx)}
                    className={`w-full p-4 border border-border rounded-md text-left flex items-center gap-4 transition-all hover:border-volt active:scale-[0.98] ${
                      hasSelected && selectedIndex === originalIdx
                        ? `border-${color} bg-${color}/10 text-${color}`
                        : ""
                    }`}
                  >
                    <div
                      className={`size-8 grid place-items-center text-xs font-bold shrink-0 bg-${color}/20 text-${color}`}
                    >
                      {letter}
                    </div>
                    <span className="font-medium">{question.options[originalIdx]}</span>
                  </button>
                );
              })}
            </div>
          )}
          {hasSelected && (
            <p className="font-mono text-[10px] uppercase text-volt text-center">
              Answer selected — choose your confidence
            </p>
          )}
        </div>
      )}

      {/* --- Screen 2: Confidence Selection --- */}
      {isChoosingConfidence && hasSelected && (
        <div className="space-y-5">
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
            {/* Play Safe */}
            <button
              disabled={timedOut || submitting}
              onClick={() => {
                setSubmitting(true);
                onSubmitConfidence("safe");
              }}
              className="w-full p-6 border-2 border-volt/40 bg-volt/5 rounded-md flex flex-col items-center gap-3 transition-all hover:border-volt hover:bg-volt/10 active:scale-[0.98]"
            >
              <div className="size-10 bg-volt/20 text-volt grid place-items-center rounded-lg shrink-0">
                <span className="text-[10px] uppercase font-bold tracking-widest">PLAY</span>
                <span className="text-[10px] uppercase font-bold tracking-widest">SAFE</span>
              </div>
              <p className="font-display text-xl italic text-volt">+{safeResult.points}</p>
              <p className="font-mono text-[10px] uppercase text-foreground/50 leading-relaxed text-center">
                Correct: +{safeResult.points} pts · Wrong: 0 pts · Streak resets
              </p>
            </button>

            {/* Confident */}
            <button
              disabled={timedOut || submitting}
              onClick={() => {
                setSubmitting(true);
                onSubmitConfidence("confident");
              }}
              className="w-full p-6 border-2 border-pink-shock/40 bg-pink-shock/5 rounded-md flex flex-col items-center gap-3 transition-all hover:border-pink-shock hover:bg-pink-shock/10 active:scale-[0.98]"
            >
              <div className="size-10 bg-pink-shock/20 text-pink-shock grid place-items-center rounded-lg shrink-0">
                <span className="text-[10px] uppercase font-bold tracking-widest">CON</span>
                <span className="text-[10px] uppercase font-bold tracking-widest">FIDENT</span>
              </div>
              <p className="font-display text-xl italic text-pink-shock">
                {confidentSign}
                {confidentResult.points}
              </p>
              <p className="font-mono text-[10px] uppercase text-foreground/50 leading-relaxed text-center">
                Correct: +{confidentResult.points} pts · Wrong:{confidentWrongSign}
                {Math.abs(confidentPenalty.points)} pts · Streak resets
              </p>
            </button>
          </div>

          <div className="bg-amber-spark/10 border border-amber-spark/30 p-4 rounded-md">
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-spark">
              Your confidence streak: {confidenceStreak}
            </p>
            <p className="font-mono text-xs text-foreground/60 mt-1">
              Streak is calculated before this answer. A correct answer moves you up a band; a wrong
              answer resets to zero.
            </p>
          </div>

          {timedOut && (
            <p className="font-mono text-[10px] uppercase text-pink-shock text-center">
              Time expired — answer not submitted
            </p>
          )}
        </div>
      )}

      {/* Submitting / locked state */}
      {submitting && (
        <div className="text-center py-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-volt/40 bg-volt/10">
            <span className="size-2 bg-volt rounded-full animate-pulse" />
            <span className="font-mono text-[10px] uppercase tracking-widest text-volt">
              Scoring…
            </span>
          </div>
          <p className="font-mono text-xs uppercase text-foreground/40">
            Your answer and confidence are locked
          </p>
        </div>
      )}
    </div>
  );
}
