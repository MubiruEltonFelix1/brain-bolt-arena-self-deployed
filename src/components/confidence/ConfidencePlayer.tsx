"use client";

import { useRef } from "react";
import { computeConfidenceScore, type ConfidenceLevel } from "@/lib/confidence-scoring";

type ConfidencePlayerProps = {
  remainingSec: number;
  answerLabel: string;
  paused: boolean;
  onChangeAnswer: () => void;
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
  remainingSec, answerLabel, paused, onChangeAnswer,
  confidenceStreak,
  submitting,
  onSubmitConfidence,
  roundNumber,
  totalRounds,
}: ConfidencePlayerProps) {
  const sent = useRef(false);
  const expired = remainingSec <= 0;
  const locked = paused || expired || submitting;
  const bonus = (isCorrect: boolean) => computeConfidenceScore({
    streak: confidenceStreak, isCorrect, confidenceLevel: "confident",
  }).points;

  function choose(level: ConfidenceLevel) {
    if (locked || sent.current) return;
    sent.current = true;
    onSubmitConfidence(level);
  }

  return (
    <section aria-label="Choose confidence" className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#08162b] p-4 sm:p-6 text-white space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide">
        <span>Round {roundNumber} / {totalRounds}</span>
        <span className="text-amber-spark">Streak {confidenceStreak}</span>
        <span role="timer" className={"rounded-full px-3 py-2 tabular-nums " + (remainingSec <= 5 ? "bg-rose-500/20 text-rose-200":"bg-white/10")}>
          {paused ? "Paused" : remainingSec + "s"}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-white/65 uppercase text-[11px] tracking-wider">Your answer</p>
          <p className="font-bold break-words line-clamp-2">{answerLabel}</p>
        </div>
        <button type="button" className="text-volt min-h-11 text-sm disabled:opacity-50" disabled={locked} onClick={onChangeAnswer}>Change</button>
      </div>
      <h2 className="text-3xl font-display italic uppercase">How sure are you?</h2>
      <div className="grid gap-3">
        <button type="button" onClick={() => choose("safe")} disabled={locked}
          className="text-left rounded-2xl p-4 border border-cyan-300/50 bg-cyan-400/10 hover:bg-cyan-400/20 focus-visible:outline-cyan-200 active:scale-[.99] disabled:opacity-50">
          <span className="block text-xl font-bold text-cyan-200">Not confident</span>
          <span className="block text-sm mt-1">Keep your normal score. No extra risk.</span>
        </button>
        <button type="button" onClick={() => choose("confident")} disabled={locked}
          className="text-left rounded-2xl p-4 border border-volt/60 bg-volt/10 hover:bg-volt/20 focus-visible:outline-volt active:scale-[.99] disabled:opacity-50">
          <span className="block text-xl font-bold text-volt">Confident</span>
          <span className="mt-2 flex gap-2 flex-wrap text-sm font-bold">
            <span className="bg-black/30 text-volt px-3 py-2 rounded-xl">Right +{bonus(true)}</span>
            <span className="bg-black/30 text-rose-200 px-3 py-2 rounded-xl">Wrong −{Math.abs(bonus(false))}</span>
          </span>
          <span className="block mt-2 text-sm">Added to or taken from your normal score.</span>
        </button>
      </div>
      <p role="status" className="text-center text-sm text-white/80">
        {submitting ? "Submitting your answer…" : paused ? "Waiting for the host to resume." : expired ? "Time’s up. Answer not submitted." : "Tap one option to submit before time runs out."}
      </p>
    </section>
  );
}
