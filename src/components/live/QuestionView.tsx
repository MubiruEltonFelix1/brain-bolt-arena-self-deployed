import { useState, useRef, useMemo, useEffect } from "react";
import { Choices } from "./Signature";
import { MobileIcon } from "../MobileIcon";
import { seededShuffle } from "@/lib/game";
import { MapPicker } from "../MapPicker";
import { NumberGuess } from "../NumberGuess";
import { OrderingBoard } from "../OrderingBoard";
import { formatNumber, getNumberFormat } from "@/lib/number-format";
import { liveRevealBlur } from "@/lib/question-registry";
import { playSound, haptic } from "@/lib/sound";
export type PlayQuestion = {
  id: string;
  text: string;
  options: string[];
  correct_index: number; // -1 until revealed
  position: number;
  time_limit_sec: number | null;
  point_value: number;
  question_type: string;
  image_url: string | null;
  double_points: boolean;
  max_distance_km: number | null;
  number_min: number | null;
  number_max: number | null;
  reveal_stages: number | null;
  audio_url: string | null;
};

export function QuestionView({
  silent = false,
  paused,
  question,
  shuffledOptionIdx,
  remainingSec,
  remainingMs,
  totalMs,
  onAnswer,
  onSubmitGeo,
  onSubmitNumber,
  onSubmitText,
  onSubmitOrdering,
  streak,
}: {
  question: PlayQuestion;
  shuffledOptionIdx: number[];
  paused: boolean;
  silent?: boolean;
  remainingSec: number;
  remainingMs: number;
  totalMs: number;
  onAnswer: (i: number) => void;
  onSubmitGeo: (lat: number, lng: number) => void;
  onSubmitNumber: (value: number) => void;
  onSubmitText: (text: string) => void;
  onSubmitOrdering: (order: number[]) => void;
  roundNumber: number;
  totalRounds: number;
  streak: number;
}) {
  const isTrueFalse = question.question_type === "true_false";
  const isMap = question.question_type === "map_pin";
  const isNum = question.question_type === "number";
  const isType = question.question_type === "type";
  const isFeedback = question.question_type === "feedback";
  const isReveal = question.question_type === "image_reveal";
  const isAudio = question.question_type === "audio";
  const isOrdering = question.question_type === "ordering";

  const nMin = question.number_min ?? 0;
  const nMax = question.number_max ?? 100;
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [num, setNum] = useState<number>(Math.round((nMin + nMax) / 2));
  const [typed, setTyped] = useState<string>("");
  const [submittedText, setSubmittedText] = useState(false);
  const shuffledOrder = useMemo(
    () =>
      isOrdering
        ? seededShuffle(
            question.options.map((_, i) => i),
            question.id + "-ord",
          )
        : [],
    [isOrdering, question.id, question.options.length],
  );
  const [orderItems, setOrderItems] = useState<Array<{ id: string; label: string; orig: number }>>(
    () => shuffledOrder.map((orig) => ({ id: `it-${orig}`, orig, label: question.options[orig] })),
  );
  useEffect(() => {
    if (isOrdering) {
      setOrderItems(
        shuffledOrder.map((orig) => ({ id: `it-${orig}`, orig, label: question.options[orig] })),
      );
    }
  }, [question.id]);
  const [orderingSubmitted, setOrderingSubmitted] = useState(false);
  const timedOut = paused || remainingMs <= 0;

  const elapsedMs = Math.max(0, totalMs - remainingMs);
  const {
    stage: stageIdx,
    stages: revealStages,
    blurPx,
  } = liveRevealBlur(elapsedMs, totalMs, question.reveal_stages);

  // Instant tactile + audio feedback the moment a player commits their answer.
  const tapFeedback = () => {
    haptic(15);
    if (!silent) playSound("select");
  };

  // Desktop keyboard shortcuts for binary / multiple-choice questions:
  // 1-6 or A-F for choice options; 1/T or 2/F for True/False.
  useEffect(() => {
    if (timedOut || isMap || isNum || isType || isFeedback || isOrdering) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if (isTrueFalse) {
        if (key === "1" || key === "t") {
          e.preventDefault();
          tapFeedback();
          onAnswer(0);
        } else if (key === "2" || key === "f") {
          e.preventDefault();
          tapFeedback();
          onAnswer(1);
        }
        return;
      }
      const digit = /^[1-6]$/.test(key) ? parseInt(key, 10) - 1 : -1;
      const letter = /^[a-f]$/.test(key) ? key.charCodeAt(0) - 97 : -1;
      const displayIdx = digit >= 0 ? digit : letter;
      if (displayIdx >= 0 && displayIdx < shuffledOptionIdx.length) {
        e.preventDefault();
        tapFeedback();
        onAnswer(shuffledOptionIdx[displayIdx]);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div inert={paused} className="space-y-5 sig-playing">
      {streak >= 2 && (
        <div className="text-center text-amber-spark font-bold">Streak ×{streak}</div>
      )}
      {isReveal && question.image_url && (
        <div className="bg-card border border-border overflow-hidden">
          <div className="relative w-full aspect-video bg-background overflow-hidden">
            <img
              src={question.image_url}
              alt={`Progressively revealed image for the question: ${question.text}`}
              className="absolute inset-0 w-full h-full object-contain"
              style={{ filter: `blur(${blurPx}px)`, transition: "filter 400ms linear" }}
            />
          </div>
          <div className="px-3 py-2 border-t border-border flex items-center justify-between font-mono text-[10px] uppercase text-foreground/60">
            <span>
              <MobileIcon symbol="🖼️" /> Reveal stage {stageIdx + 1} / {revealStages}
            </span>
            <span className="text-volt">Answer fast — more points</span>
          </div>
        </div>
      )}

      {isAudio && question.audio_url && (
        <AudioAutoplayer key={question.id} url={question.audio_url} />
      )}

      {question.image_url && !isMap && !isReveal && (
        <div className="bg-card border border-border overflow-hidden">
          <img
            src={question.image_url}
            alt={`Illustration for the question: ${question.text}`}
            className="w-full max-h-72 object-contain bg-background"
          />
        </div>
      )}

      {isMap ? (
        <div className="space-y-3">
          <MapPicker height={340} guess={pin} onPick={(lat, lng) => setPin({ lat, lng })} />
          <p className="font-mono text-[10px] uppercase text-foreground/60 text-center">
            {pin
              ? `Pin @ ${pin.lat.toFixed(3)}, ${pin.lng.toFixed(3)}`
              : "Tap the map to drop your pin"}
          </p>
          <button
            disabled={timedOut || !pin}
            onClick={() => {
              tapFeedback();
              if (pin) onSubmitGeo(pin.lat, pin.lng);
            }}
            className="w-full bg-volt text-background font-display text-xl py-3 skew-cta disabled:opacity-30 disabled:cursor-not-allowed"
          >
            LOCK IN PIN
          </button>
        </div>
      ) : isNum ? (
        <div className="sig-slider space-y-4 bg-card border border-border p-5">
          <NumberGuess
            min={nMin}
            max={nMax}
            value={num}
            onChange={setNum}
            format={getNumberFormat(question.options)}
          />
          <div className="flex justify-center gap-5">
            <button
              disabled={timedOut || num <= nMin}
              className="sig-replay"
              onClick={() => setNum(Math.max(nMin, num - 1))}
            >
              − 1
            </button>
            <button
              disabled={timedOut || num >= nMax}
              className="sig-replay"
              onClick={() => setNum(Math.min(nMax, num + 1))}
            >
              + 1
            </button>
          </div>
          <button
            disabled={timedOut}
            onClick={() => {
              tapFeedback();
              onSubmitNumber(num);
            }}
            className="w-full bg-volt text-background font-display text-xl py-3 skew-cta"
          >
            LOCK IN {formatNumber(num, getNumberFormat(question.options))}
          </button>
        </div>
      ) : isType || isFeedback ? (
        <form
          className="space-y-3 bg-card border border-border p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (submittedText || timedOut || !typed.trim()) return;
            tapFeedback();
            setSubmittedText(true);
            onSubmitText(typed);
          }}
        >
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus
            autoCapitalize={isFeedback ? "sentences" : "off"}
            autoComplete="off"
            autoCorrect={isFeedback ? "on" : "off"}
            spellCheck={isFeedback}
            disabled={submittedText || timedOut}
            placeholder={
              isFeedback ? question.options[0] || "Share your thoughts…" : "Type your answer…"
            }
            className="w-full bg-background border border-border p-4 text-lg focus:outline-none focus:border-volt disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={submittedText || timedOut || !typed.trim()}
            className="w-full bg-volt text-background font-display text-xl py-3 skew-cta disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {isFeedback ? "SUBMIT RESPONSE" : "LOCK IN ANSWER"}
          </button>
        </form>
      ) : isOrdering ? (
        <div className="space-y-3 bg-card border border-border p-4">
          <p className="font-mono text-[10px] uppercase text-foreground/60">
            <MobileIcon symbol="🔀" /> Drag to reorder — top = first
          </p>
          <OrderingBoard
            showArrows
            items={orderItems.map((it) => ({ id: it.id, label: it.label }))}
            onReorder={(next) =>
              setOrderItems(
                next.map((n) => {
                  const found = orderItems.find((it) => it.id === n.id);
                  return { id: n.id, label: n.label, orig: found ? found.orig : 0 };
                }),
              )
            }
            disabled={orderingSubmitted || timedOut}
          />
          <button
            type="button"
            disabled={orderingSubmitted || timedOut}
            onClick={() => {
              if (orderingSubmitted || timedOut) return;
              tapFeedback();
              setOrderingSubmitted(true);
              onSubmitOrdering(orderItems.map((it) => it.orig));
            }}
            className="w-full bg-volt text-background font-display text-xl py-3 skew-cta disabled:opacity-30 disabled:cursor-not-allowed"
          >
            LOCK IN ORDER
          </button>
        </div>
      ) : (
        <Choices
          binary={isTrueFalse}
          options={question.options}
          indices={shuffledOptionIdx}
          disabled={timedOut}
          answer={(index) => {
            tapFeedback();
            onAnswer(index);
          }}
        />
      )}
    </div>
  );
}

function AudioAutoplayer({ url }: { url: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    let cancelled = false;
    const controller = new AbortController();
    const tryPlay = () =>
      el.play().then(() => {
        if (!cancelled) setPlaying(true);
      });
    tryPlay().catch(() => {
      if (cancelled) return;
      // Autoplay blocked — retry on the next user interaction anywhere in the document.
      const handler = () => {
        tryPlay()
          .catch(() => {})
          .finally(() => {
            document.removeEventListener("pointerdown", handler);
            document.removeEventListener("keydown", handler);
            document.removeEventListener("touchstart", handler);
          });
      };
      document.addEventListener("pointerdown", handler, { once: true, signal: controller.signal });
      document.addEventListener("keydown", handler, { once: true, signal: controller.signal });
      document.addEventListener("touchstart", handler, { once: true, signal: controller.signal });
    });
    return () => {
      cancelled = true;
      controller.abort();
      el.pause();
    };
  }, [url]);

  return (
    <div className="bg-card border border-border p-4">
      <div className="flex items-center gap-3">
        <span className="text-2xl">
          <MobileIcon symbol="🎧" />
        </span>
        <div className="flex-1">
          <p className="font-mono text-[10px] uppercase text-foreground/60">Audio question</p>
          <p className="font-mono text-xs uppercase text-volt">
            {ended ? "Playback complete" : playing ? "Playing — one play only" : "Loading…"}
          </p>
        </div>
      </div>
      <audio
        ref={audioRef}
        src={url}
        preload="auto"
        onEnded={() => {
          setEnded(true);
          setPlaying(false);
        }}
      />
    </div>
  );
}
