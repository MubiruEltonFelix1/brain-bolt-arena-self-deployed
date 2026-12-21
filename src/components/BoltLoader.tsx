/**
 * BrainBolt's loading mark ("Strike"): a lightning bolt draws itself, lights
 * up and throws sparks. Pure SVG + CSS (keyframes live in styles.css), so it
 * renders on the server and costs nothing to load. Reduced motion shows a
 * still, lit bolt.
 *
 * Router- and hook-free so it can be used anywhere, including error and
 * pending screens that render before the app is ready.
 */

// A slanted bolt to match the italic brand mark. Drawn in a 64x80 box.
const BOLT = "M38 4 L10 46 H30 L24 76 L54 32 H34 Z";

export function BoltLoader({
  size = 64,
  label = "Loading",
  decorative = false,
  className = "",
}: {
  /** Height in px; width follows the bolt's 4:5 shape. */
  size?: number;
  /** Announced to screen readers. Ignored when decorative. */
  label?: string;
  /** Set when surrounding text already announces the wait. */
  decorative?: boolean;
  className?: string;
}) {
  const svg = (
    <svg
      viewBox="-10 -8 84 96"
      width={Math.round(size * 0.875)}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`bolt-loader ${className}`}
    >
      <path d={BOLT} className="bolt-loader__track" strokeWidth={3.5} strokeLinejoin="round" />
      <path
        d={BOLT}
        pathLength={1}
        className="bolt-loader__stroke"
        strokeWidth={3.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <line x1="46" y1="12" x2="57" y2="5" className="bolt-loader__spark" strokeWidth={3} strokeLinecap="round" />
      <line x1="14" y1="60" x2="3" y2="67" className="bolt-loader__spark" strokeWidth={3} strokeLinecap="round" />
      <line x1="55" y1="41" x2="67" y2="43" className="bolt-loader__spark" strokeWidth={3} strokeLinecap="round" />
    </svg>
  );

  if (decorative) return svg;
  return (
    <span role="status" className="inline-flex">
      {svg}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * A whole-page wait: the bolt with a short caption, centred. `fill="screen"`
 * takes the full viewport; `fill="section"` sits inside a shell's main area.
 */
export function PageLoader({
  label = "Loading",
  fill = "screen",
}: {
  label?: string;
  fill?: "screen" | "section";
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={`${fill === "screen" ? "min-h-screen bg-background" : "min-h-[60vh]"} grid place-items-center px-6`}
    >
      <div className="flex flex-col items-center gap-4">
        <BoltLoader decorative />
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-foreground/50">{label}</p>
      </div>
    </div>
  );
}
