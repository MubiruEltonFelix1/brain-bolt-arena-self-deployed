import { useState } from "react";
import { AvatarPicker } from "@/components/AvatarPicker";
import { DEFAULT_AVATAR_ID } from "@/lib/avatar";
import {
  completedGames,
  crewColors,
  crewGear,
  crewId,
  crewImage,
  crewNames,
  parseCrew,
  type Look,
} from "@/lib/crew";
const accents = [
  "conic-gradient(#ffb92d,#c7ff00,#5df,#b285ff,#ffb92d)",
  "#47e6bd",
  "#ad83ff",
  "#ffba28",
  "#ff646c",
  "#54adff",
];
export function CrewPicker({
  value,
  onChange,
  initialOpen = false,
  crewOnly,
}: {
  initialOpen?: boolean;
  crewOnly?: boolean;
  value: string;
  onChange: (id: string) => void;
}) {
  const [games] = useState(() => completedGames());
  const [last, setLast] = useState("crew1-000");
  const [open, setOpen] = useState(initialOpen);
  const look = parseCrew(value);
  if (!look)
    return (
      <div className="space-y-2">
        <button type="button" className="text-volt py-2 text-sm" onClick={() => onChange(last)}>
          Use Island crew
        </button>
        <AvatarPicker value={value} onChange={onChange} columns={5} />
      </div>
    );
  const [n, c, g] = look;
  function change(next: Look) {
    onChange(crewId(next));
  }
  return (
    <div className="rounded-2xl border border-border bg-card p-3 space-y-3">
      <div className={crewOnly ? "hidden" : "flex items-center gap-3"}>
        <img
          src={crewImage(value)!}
          width={74}
          height={74}
          alt=""
          className="rounded-xl bg-gradient-to-b from-cyan-700/40 to-background"
        />
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl uppercase italic">{crewNames[n]}</div>
          <p className="text-xs text-foreground/70">
            {crewColors[c]} · {g ? crewGear[g] : "No gear"}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          className="rounded-lg bg-volt px-3 min-h-11 text-sm font-bold text-black"
          onClick={() => setOpen(!open)}
        >
          {open ? "Done" : "Change"}
        </button>
      </div>
      {(crewOnly || open) && (
        <>
          <div className="grid grid-cols-4 gap-1">
            {crewNames.map((name, i) => (
              <button
                type="button"
                className="border border-transparent aria-pressed:border-volt rounded-xl text-xs pb-1"
                key={name}
                aria-pressed={i === n}
                onClick={() => change([i, 0, g])}
              >
                <img className="mx-auto w-14" src={crewImage(crewId([i, 0, 0]))!} alt="" />
                {name}
              </button>
            ))}
          </div>
          <div className="flex justify-between">
            {crewColors.map((name, i) => (
              <button
                type="button"
                key={name}
                aria-label={name}
                title={name}
                aria-pressed={c === i}
                className="grid flex-1 min-h-11 place-items-center"
                onClick={() => change([n, i, g])}
              >
                <span
                  className={
                    "block rounded-full size-7 " +
                    (c === i ? "ring-2 ring-white ring-offset-2 ring-offset-black" : "")
                  }
                  style={{ background: accents[i] }}
                />
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {crewGear.map((name, i) => (
              <button
                type="button"
                key={name}
                disabled={i > 3 + games && i !== g}
                aria-pressed={i === g}
                className="rounded-lg bg-background text-xs aria-pressed:text-volt min-h-11"
                onClick={() => change([n, c, i])}
              >
                {name}
                {i > 3 + games && i !== g && (
                  <small className="block text-white/60">
                    Finish {i - 3} {i === 4 ? "game" : "games"}
                  </small>
                )}
              </button>
            ))}
          </div>
          <button
            hidden={crewOnly}
            type="button"
            className="text-sm text-foreground/75 py-2"
            onClick={() => {
              setLast(value);
              onChange(DEFAULT_AVATAR_ID);
            }}
          >
            Use classic avatars
          </button>
        </>
      )}
    </div>
  );
}
