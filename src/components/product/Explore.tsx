import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Radio, Sparkles, Trophy, Palette, ChartColumn, ChevronDown, Check } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../ui/dialog";
import "./product.css";

const items = [
  [
    Radio,
    "Live hosting",
    "Run your quiz from the crowd.",
    "Put the questions on a projector and keep the controls on your phone. Players join with a PIN or QR code.",
    [
      "Pair a phone as your remote",
      "Pause a question or add 15 seconds",
      "Reveal answers and the top five at your pace",
    ],
    "Pause round",
    "Resume round",
    "space",
  ],
  [
    Sparkles,
    "Bolt AI",
    "Turn your notes into a quiz.",
    "Start with a topic, PDF or photo. Choose the difficulty and formats, then review every slide before anyone plays.",
    [
      "Mix question types in one draft",
      "Ask Bolt to rewrite a tricky prompt",
      "Edit the answers and timing yourself",
    ],
    "Rewrite prompt",
    "Original prompt",
    "science",
  ],
  [
    Trophy,
    "Leagues",
    "Make every matchday count.",
    "Build a season for your campus, venue or team. Players can follow their position as each game changes the table.",
    [
      "Invite players and manage registration",
      "Plan upcoming matchdays",
      "Track standings across the season",
    ],
    "Next matchday",
    "Previous matchday",
    "basketball",
  ],
  [
    Palette,
    "Branding",
    "Give the room your colours.",
    "Bring your event identity into the lobby. Choose an environment and pair it with your logo and colours.",
    [
      "Save a reusable branding profile",
      "Choose Bolt Island or your own backdrop",
      "Preview the look before players join",
    ],
    "Switch theme",
    "Restore theme",
    "nature",
  ],
  [
    ChartColumn,
    "Reports",
    "See where the room split.",
    "Open a finished session to compare accuracy, response times and individual scores. Find the question worth revisiting.",
    [
      "Review results player by player",
      "Compare responses across questions",
      "Export a CSV or print the report",
    ],
    "Show question 2",
    "Show question 1",
    "cinema",
  ],
] as const;
import { crew } from "./crew";
export function Explore() {
  const [index, select] = useState(0),
    [open, toggle] = useState(false),
    [changed, flip] = useState(false);
  const [Icon, title, heading, intro, points, action, undo, pic] = items[index];
  const buttons = items.map(([Glyph, name], i) => (
    <button
      key={name}
      aria-pressed={index === i}
      onClick={() => {
        select(i);
        flip(false);
        toggle(false);
      }}
    >
      <Glyph size={18} />
      {name}
    </button>
  ));
  return (
    <section className="bb-explore" aria-label="Explore BrainBolt">
      <div className="flex items-center justify-between">
        <h2>Explore BrainBolt</h2>
        <Link className="text-volt font-bold py-3" to="/arena" search={{}}>
          Take a tour →
        </Link>
      </div>
      <div className="bb-tabs">{buttons}</div>
      <Dialog open={open} onOpenChange={toggle}>
        <DialogTrigger className="bb-switch">
          <Icon size={19} />
          {title}
          <span className="ml-auto text-xs text-white/70">Change</span>
          <ChevronDown size={18} />
        </DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Explore BrainBolt</DialogTitle>
          <div className="bb-options">{buttons}</div>
        </DialogContent>
      </Dialog>
      <article className="bb-spot" key={title}>
        <div>
          <strong className="hidden md:flex items-center gap-2 text-volt uppercase tracking-widest text-xs">
            <Icon size={18} />
            {title}
          </strong>
          <h3>{heading}</h3>
          <p>{intro}</p>
          <ul>
            {points.map((t) => (
              <li key={t}>
                <Check size={17} className="text-volt shrink-0" />
                {t}
              </li>
            ))}
          </ul>
          {index === 1 ? (
            <Link className="bb-go" to="/create">
              Create with Bolt AI →
            </Link>
          ) : index === 2 ? (
            <Link className="bb-go" to="/leagues">
              Explore leagues →
            </Link>
          ) : (
            <Link
              className="bb-go"
              to="/hosting"
              search={{ panel: index === 0 ? "guide" : index === 4 ? "history" : "settings" }}
            >
              {index === 0 ? "Try a rehearsal" : index === 4 ? "Session history" : "Host settings"}{" "}
              →
            </Link>
          )}
        </div>
        <div
          className="bb-scene"
          style={{
            backgroundImage:
              "linear-gradient(#0509229c,#070922ec),url(/arena/photos/" +
              (index === 3 && changed ? "travel" : pic) +
              ".webp)",
          }}
        >
          <strong className="text-xs text-volt tracking-widest uppercase">{title} · Demo</strong>
          {index === 0 && (
            <>
              <b>{changed ? "Paused" : "18 sec"}</b>
              <h4>Which planet rotates on its side?</h4>
              <div className="flex justify-center">
                {crew.map((id) => (
                  <img
                    key={id}
                    loading="lazy"
                    alt=""
                    className="w-1/4 max-w-22"
                    src={"/crew/" + id + ".webp"}
                  />
                ))}
              </div>
              <small>{changed ? "Answers locked" : "3 of 4 answers in"}</small>
            </>
          )}
          {index === 1 && (
            <>
              <small>01 / 10 · Science</small>
              <h4>
                {changed
                  ? "Which planet spins with its axis tilted almost 98 degrees?"
                  : "Which planet rotates on its side?"}
              </h4>
              <div className="grid grid-cols-2 gap-2 w-full">
                {["Venus", "Mars", "✓ Uranus", "Neptune"].map((t, i) => (
                  <span
                    key={t}
                    className={
                      "rounded-xl p-3 " + (i === 2 ? "bg-volt text-black" : "bg-[#26253f]")
                    }
                  >
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}
          {index === 2 && (
            <>
              <h4>
                Kampala trivia league
                <br />
                Matchday {changed ? 3 : 2}
              </h4>
              {(changed ? ["Makerere", "Kyambogo", "MUBS"] : ["Kyambogo", "Makerere", "MUBS"]).map(
                (n, i) => (
                  <div key={n} className="bb-stat">
                    <span className="text-volt">0{i + 1}</span>
                    {n}
                    <span className="ml-auto">
                      {(changed ? [26, 24, 20] : [18, 16, 12])[i]} pts
                    </span>
                  </div>
                ),
              )}
            </>
          )}
          {index === 3 && (
            <>
              <b style={{ color: changed ? "#ffca59" : "#cdff00" }}>
                {changed ? "Sunset Social" : "Campus Cup"}
              </b>
              <h4>brainboltarena.online</h4>
              <strong className="bg-white text-black text-3xl px-6 py-3 -skew-x-6">134 965</strong>
            </>
          )}
          {index === 4 && (
            <>
              <small>Question {changed ? 2 : 1} · 40 players</small>
              <h4>{changed ? 45 : 80}% correct</h4>
              {(changed ? [10, 18, 9, 3] : [32, 3, 4, 1]).map((n, i) => (
                <div className="bb-stat" key={i}>
                  {"ABCD"[i]}
                  <span className="flex-1">
                    <i
                      className="block rounded h-3"
                      style={{
                        width: n * 2.5 + "%",
                        background: i === Number(changed) ? "#cdff00" : "#a697ff",
                      }}
                    />
                  </span>
                  {n}
                </div>
              ))}
            </>
          )}
          <button onClick={() => flip(!changed)}>{changed ? undo : action}</button>
        </div>
      </article>
    </section>
  );
}
