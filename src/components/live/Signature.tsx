import type { Reply } from "./responses";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatNumber, getNumberFormat } from "@/lib/number-format";
import "./Signature.css";

const shapes = [
  "M19 1 4 19h10L11 31l17-19H17Z",
  "M1 26 12 6h7L8 26ZM14 26 25 6h7L21 26Z",
  "M16 1 31 16 16 31 1 16ZM16 10 10 16 16 22 22 16Z",
  "M16 1a15 15 0 1 0 .01 0M16 9a7 7 0 1 0 .01 0",
  "M16 1 31 30H1Z",
  "M12 1h8v11h11v8H20v11h-8V20H1v-8h11Z",
  "M1 16l5-5 7 7L26 4l5 5-18 19Z",
  "M3 8l5-5 8 8 8-8 5 5-8 8 8 8-5 5-8-8-8 8-5-5 8-8Z",
];
export function Choices({
  options,
  binary,
  indices,
  answer,
  disabled,
}: {
  options: string[];
  binary: boolean;
  indices?: number[];
  answer?: (i: number) => void;
  disabled?: boolean;
}) {
  const labels = binary ? ["True", "False"] : options;
  return (
    <div className={"sig-grid" + (binary ? " binary" : "")}>
      {(binary ? [0, 1] : (indices ?? labels.map((_, i) => i))).map((i, pos) => {
        const shape = binary ? 6 + i : i % 6;
        const className = "sig-tile tone-" + shape;
        const path = <path fillRule="evenodd" fill="currentColor" d={shapes[shape]} />;
        const content = (
          <>
            <svg viewBox="0 0 32 32" aria-hidden>
              {path}
            </svg>
            <span>{labels[i]}</span>
            <svg className="echo" viewBox="0 0 32 32" aria-hidden>
              {path}
            </svg>
            {answer && !binary && <small>{String.fromCharCode(65 + pos)}</small>}
          </>
        );
        return answer ? (
          <button
            key={i}
            type="button"
            className={className}
            disabled={disabled}
            onClick={() => answer(i)}
          >
            {content}
          </button>
        ) : (
          <div key={i} className={className}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function NumberReveal({
  min,
  max,
  correct,
  options,
  guess,
}: {
  min: number;
  max: number;
  correct: number;
  options: string[];
  guess?: number;
}) {
  const [progress, set] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(1);
      return;
    }
    let id = 0;
    const start = performance.now();
    function tick(t: number) {
      const f = Math.max(0, Math.min(1, (t - start) / 1500));
      set(1 - (1 - f) ** 2);
      if (f < 1) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [correct, min]);
  const fmt = (n: number) => formatNumber(n, getNumberFormat(options));
  const pct = (n: number) => Math.max(0, Math.min(100, ((n - min) / (max - min || 1)) * 100)) + "%";
  const n = progress === 1 ? correct : Number((min + (correct - min) * progress).toFixed(2));
  return (
    <div className="sig-number">
      <strong className={progress === 1 ? "land" : ""}>{fmt(n)}</strong>
      <div className="sig-track">
        <div style={{ width: pct(n) }} />
        {guess != null && <i style={{ left: pct(guess) }} />}
      </div>
      <div className="flex justify-between">
        <span>{fmt(min)}</span>
        <span>{fmt(max)}</span>
      </div>
      {guess != null && progress === 1 && (
        <p>
          Your pick · {fmt(guess)} · Off by {fmt(Math.abs(guess - correct))}
        </p>
      )}
    </div>
  );
}

// Animate the real rows using measured offsets, including wrapped labels.
export function SortReveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rows = Array.from(root.children) as HTMLElement[];
    if (rows.length < 2) return;
    const positions = rows.map((_, i) => i);
    const frames = rows.map(() => [] as Keyframe[]);
    for (let step = 0; step < 5; step++) {
      for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * i);
        [positions[i], positions[j]] = [positions[j], positions[i]];
      }
      let top = rows[0].offsetTop;
      for (const i of positions) {
        frames[i].push({
          transform: "translateY(" + (top - rows[i].offsetTop) + "px)",
          easing: "ease-in-out",
        });
        top += rows[i].offsetHeight + parseFloat(getComputedStyle(root).rowGap);
      }
    }
    const animations = rows.map((row, i) =>
      row.animate([...frames[i], { transform: "translateY(0)" }], 1900),
    );
    return () => animations.forEach((a) => a.cancel());
  }, []);
  return (
    <div ref={ref} className="sig-sort">
      {children}
    </div>
  );
}

export function ResponseWall({ groups, answer }: { groups: Reply[]; answer?: string }) {
  const [phase, set] = useState("show");
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(groups.length / 12));
  const wall = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase !== "show") return;
    const scroll = setTimeout(() => {
      if (wall.current && wall.current.scrollHeight > wall.current.clientHeight + 2) {
        wall.current.scrollTo({
          top: wall.current.scrollHeight,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
      }
    }, 1800);
    const timer = setTimeout(() => {
      if (page + 1 < pages) setPage(page + 1);
      else if (answer) set("fall");
      else if (pages > 1) setPage(0);
    }, 3600);
    return () => {
      clearTimeout(scroll);
      clearTimeout(timer);
    };
  }, [page, pages, answer, phase]);
  useEffect(() => {
    if (phase !== "fall") return;
    const timer = setTimeout(() => set("winner"), 850);
    return () => clearTimeout(timer);
  }, [phase]);
  const count = groups.reduce((n, g) => n + (g.correct ? g.count : 0), 0);
  return (
    <div className="space-y-3 text-center">
      {phase === "winner" ? (
        <div className="sig-win">
          {answer}
          <small>
            {count} correct out of {groups.reduce((n, g) => n + g.count, 0)} responses
          </small>
        </div>
      ) : (
        <div ref={wall} key={page} className={"sig-wall " + phase}>
          {groups.slice(page * 12, page * 12 + 12).map((g, i) => (
            <div
              key={g.key}
              className={g.correct ? "accepted" : ""}
              style={{ animationDelay: i * 28 + "ms" }}
            >
              {g.label} <b>×{g.count}</b>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-center flex-wrap gap-3">
        {phase === "show" && pages > 1 && (
          <button onClick={() => setPage((page + 1) % pages)}>
            More responses · {page + 1}/{pages} →
          </button>
        )}
        {answer && (
          <button
            onClick={() => {
              setPage(0);
              set(phase === "winner" ? "show" : "winner");
            }}
          >
            {phase === "winner" ? "Replay responses" : "Show answer"}
          </button>
        )}
      </div>
    </div>
  );
}
