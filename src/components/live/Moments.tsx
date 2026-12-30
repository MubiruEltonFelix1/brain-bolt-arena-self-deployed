import { useEffect, useState } from "react";
import {
  Zap,
  Check,
  X,
  Equal,
  Diamond,
  Circle,
  Image,
  Eye,
  Volume2,
  MapPin,
  MessageCircle,
  Keyboard,
} from "lucide-react";
import { playSound, unlockAudio } from "@/lib/sound";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { headline, type Rival, pressure } from "./moment";
import "./Moments.css";

const symbols: Record<string, (typeof Zap | string)[]> = {
  mcq: [Zap, Equal, Diamond, Circle],
  true_false: [Check, X],
  number: ["0", "50", "100"],
  ordering: ["3", "1", "2"],
  image_mcq: [Image, "?"],
  image_reveal: [Eye, Image],
  audio: [Volume2, "♪"],
  type: [Keyboard, "A"],
  feedback: [MessageCircle, "…"],
  map_pin: [MapPin, "+"],
};
export function Stamps({ kind }: { kind: string }) {
  return (
    <div aria-hidden className="bb-stamps" data-kind={kind}>
      {(symbols[kind] ?? symbols.mcq).map((Icon, i) => (
        <span key={i} style={{ animationDelay: i * 80 + "ms" }}>
          {typeof Icon === "string" ? Icon : <Icon strokeWidth={3} />}
        </span>
      ))}
    </div>
  );
}
export function usePressure(seconds: number, active: boolean, questionId?: string,initialTicks?:boolean) {
  const [ticks, setTicks] = useState(false);
  useEffect(()=>{if(initialTicks!==undefined)setTicks(initialTicks)},[initialTicks]);
  const level = pressure(seconds, active);
  useEffect(() => {
    if (ticks && active && seconds > 0 && seconds <= 5 && !document.hidden) playSound("tick");
  }, [seconds, ticks, active, questionId]);
  return {
    level,
    toggle: (
      <button
        type="button"
        className="bb-ticks"
        aria-pressed={ticks}
        title="Countdown ticks during the final five seconds"
        onClick={() => {
          unlockAudio();
          setTicks(!ticks);
        }}
      >
        Ticks {ticks ? "on" : "off"}
      </button>
    ),
  };
}
export function Points({ value }: { value: number }) {
  const [amount, set] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(value);
      return;
    }
    const start = performance.now();
    let frame: number;
    function count(t: number) {
      const p = Math.min(1, Math.max(0, (t - start) / 850));
      set(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(count);
    }
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span aria-hidden>
        {value > 0 ? "+" : ""}
        {amount.toLocaleString()}
      </span>
      <span className="sr-only">{value} points</span>
    </>
  );
}
export function Story({ rows, before }: { rows: Rival[]; before: Map<string, number> }) {
  const story = headline(rows, before);
  return story ? (
    <p className="bb-news">
      <strong>{story.title}</strong> {story.text}
    </p>
  ) : null;
}
export function Rivals({
  rows,
  id,
  before,
}: {
  rows: Rival[];
  id: string;
  before: Map<string, number>;
}) {
  const index = rows.findIndex((p) => p.id === id);
  if (index < 0) return null;
  const me = rows[index],
    above = rows[index - 1];
  const delta = (before.get(id) ?? me.rank) - me.rank;
  const start = Math.max(0, Math.min(index - 1, rows.length - 3));
  return (
    <section id="round-rivals" className="bb-rivals">
      <h3>
        #{me.rank} of {rows.length}{" "}
        {delta !== 0 && (
          <span>
            {delta > 0 ? "↑" : "↓"} {Math.abs(delta)}
          </span>
        )}
      </h3>
      {rows.slice(start, start + 3).map((r) => (
        <div key={r.id} data-me={id === r.id}>
          <b>{r.rank}</b>
          <PlayerAvatar avatarId={r.avatar_id} seed={r.id} size={38} />
          <strong>{r.id === id ? "You" : r.nickname}</strong>
          <span>{r.score.toLocaleString()}</span>
        </div>
      ))}
      <p>
        {above
          ? above.score === me.score
            ? "Level with " + above.nickname
            : (above.score - me.score).toLocaleString() + " pts to catch " + above.nickname
          : "You’re leading the room"}
      </p>
    </section>
  );
}
