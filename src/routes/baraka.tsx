import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Ticket, Check, Headphones } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { setlist, correct, title, poster, rounds, sources, feature } from "@/lib/baraka";

import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
const coverUrl = createIsomorphicFn()
  .server(() => new URL(poster, getRequestUrl()).href)
  .client(() => new URL(poster, window.location.href).href);
const description =
  "Five rounds. Fifteen questions. Earn your Joshua Baraka fan pass and challenge the group chat.";
export const Route = createFileRoute("/baraka")({
  head: () => ({
    meta: [
      { title: feature.title + " | BrainBolt" },
      { property: "og:title", content: feature.title },
      { property: "og:image", content: coverUrl() },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: description },
      { property: "og:description", content: description },
      { name: "twitter:description", content: description },
      { name: "twitter:title", content: feature.title },
      { name: "twitter:image", content: coverUrl() },
    ],
  }),
  component: Baraka,
});
const primary =
  "flex items-center justify-center gap-4 bg-[#ffcd78] text-black min-h-14 rounded-xl px-6 font-bold hover:bg-white disabled:opacity-40";
const small = "font-mono text-xs tracking-widest uppercase text-[#ffcd78]";
function Baraka() {
  const [index, go] = useState(-1),
    [picks, set] = useState<string[]>([]),
    [locked, lock] = useState(false),
    [score, points] = useState(0);
  const q = setlist[index],
    done = index === setlist.length;
  const win = q && correct(q, picks);
  function next(i: number) {
    go(i);
    set([]);
    lock(false);
    if (!i) points(0);
    window.scrollTo(0, 0);
  }
  const text = done
    ? "I got " +
      score +
      "/15 on the Joshua Baraka fan challenge! " +
      title(score) +
      ". Can you beat me?"
    : "How well do you know Joshua Baraka? Take the fan challenge!";
  const share = encodeURIComponent(
    text + " " + (typeof window === "undefined" ? "" : window.location.origin) + "/baraka",
  );
  return (
    <>
      <SiteNav />
      <main className="min-h-screen bg-[#030c16] text-white px-3 pb-28 pt-1 sm:pt-4 sm:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-center mb-4 text-xs font-bold">
            <Link to="/arena" className="py-2">
              ← Arena
            </Link>
            <span className={small}>BrainBolt / Spotlight 01</span>
          </div>
          <section className="relative isolate overflow-hidden rounded-3xl border border-white/15 bg-[#061526]">
            <img
              src={poster}
              alt=""
              className={
                "absolute -z-20 object-cover object-[62%_18%] top-0 right-0 md:w-[64%] md:h-full w-full " +
                (q ? "opacity-20 h-full md:opacity-90" : "h-[56%]")
              }
            />
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#061526_45%,transparent_78%)] md:bg-[linear-gradient(90deg,#061526_36%,transparent_77%)]" />
            <div
              className={
                "md:w-[55%] p-5 sm:p-9 md:p-12 md:min-h-[610px] flex flex-col justify-center gap-3 md:gap-5 " +
                (!q ? "pt-[clamp(175px,52vw,365px)] sm:pt-96 md:pt-12" : "")
              }
            >
              {index < 0 ? (
                <>
                  <div className={small}>
                    <Headphones className="inline mr-2" size={17} /> The ultimate fan challenge
                  </div>
                  <h1 className="font-display text-[clamp(4rem,16vw,7.6rem)] md:text-[clamp(5rem,9vw,7.6rem)] font-bold uppercase leading-[.97] -skew-x-6">
                    Joshua
                    <br />
                    <span className="text-[#83eaff]">Baraka</span>
                  </h1>
                  <p className="text-base md:text-lg max-w-sm">
                    You know the hits. Do you know the stories behind them? Go 15 for 15 to earn
                    Baraka Royalty.
                  </p>
                  <div className="border-y border-dashed border-white/30 py-3 flex gap-3 items-center text-sm">
                    <Ticket className="text-[#ffcd78] shrink-0" />5 rounds · 15 questions · ~4 min
                  </div>
                  <button className={primary} onClick={() => next(0)}>
                    Start the challenge <ArrowRight />
                  </button>
                  <p className="text-xs text-white/70">
                    Free to play · No sign-in · Unofficial fan quiz
                  </p>
                </>
              ) : done ? (
                <div aria-live="polite" className="space-y-5">
                  <p className={small}>Joshua Baraka / Fan pass</p>
                  <h1 className="text-5xl uppercase font-display text-cyan-200">{title(score)}</h1>
                  <div className="text-8xl font-display">
                    {score}
                    <span className="text-4xl text-white/60"> / 15</span>
                  </div>
                  <p className="border-t border-dashed border-white/30 pt-4">
                    {score === 15
                      ? "Perfect set. Give the group chat a score to chase."
                      : "Who in your group chat can beat that?"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ["Share on X", "https://twitter.com/intent/tweet?text="],
                      ["WhatsApp", "https://wa.me/?text="],
                    ].map(([label, url]) => (
                      <a
                        key={label}
                        href={url + share}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl text-center font-bold py-4 bg-white/10"
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                  <button className={primary + " w-full"} onClick={() => next(0)}>
                    Play again <ArrowRight />
                  </button>
                </div>
              ) : (
                <form
                  key={index}
                  className="space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (locked) {
                      next(index + 1);
                      return;
                    }
                    if (picks.length !== q.key.length || !picks[0].trim()) return;
                    lock(true);
                    if (win) points(score + 1);
                  }}
                >
                  <div className="flex justify-between gap-2 text-sm">
                    <span className={small}>
                      0{1 + Math.floor(index / 3)} / {rounds[Math.floor(index / 3)]}
                    </span>
                    <span>{score} correct</span>
                  </div>
                  <div className="flex gap-1">
                    {setlist.map((_, i) => (
                      <div
                        key={i}
                        className={
                          "flex-1 h-1 rounded " + (i <= index ? "bg-cyan-200" : "bg-white/20")
                        }
                      />
                    ))}
                  </div>
                  <p className="text-sm text-cyan-200">
                    {index + 1} / 15 · {q.kind}
                  </p>
                  <h1 aria-live="polite" className="font-bold text-2xl sm:text-3xl">
                    {q.prompt}
                  </h1>
                  <div className="grid gap-2">
                    {q.options.length ? (
                      q.options.map((o) => {
                        const chosen = picks.includes(o);
                        return (
                          <button
                            type="button"
                            key={o}
                            disabled={locked}
                            aria-pressed={chosen}
                            className={
                              "rounded-xl border px-4 py-3 flex gap-3 items-center text-left font-semibold " +
                              (chosen
                                ? "bg-cyan-200 text-slate-950 border-cyan-200"
                                : "bg-[#0c2036] border-white/20 enabled:hover:border-cyan-200")
                            }
                            onClick={() =>
                              set(
                                q.key.length === 1
                                  ? [o]
                                  : chosen
                                    ? picks.filter((x) => x !== o)
                                    : picks.length < q.key.length
                                      ? [...picks, o]
                                      : picks,
                              )
                            }
                          >
                            <span className="size-6 rounded-full border grid place-items-center">
                              {chosen &&
                                (q.kind === "Put in order" ? (
                                  picks.indexOf(o) + 1
                                ) : (
                                  <Check size={16} />
                                ))}
                            </span>
                            {o}
                          </button>
                        );
                      })
                    ) : (
                      <input
                        aria-label="Your answer"
                        disabled={locked}
                        maxLength={36}
                        autoComplete="off"
                        inputMode={q.kind === "Number" ? "numeric" : "text"}
                        placeholder="Your answer"
                        className="p-4 rounded-xl bg-black/40 border border-white/40 w-full"
                        value={picks[0] ?? ""}
                        onChange={(e) => set([e.target.value])}
                      />
                    )}
                  </div>
                  {locked && (
                    <div role="status" className="p-4 rounded-xl bg-black/50 text-sm">
                      <strong className={win ? "text-cyan-200" : "text-[#ffcd78]"}>
                        {win
                          ? "Spot on!"
                          : "Answer · " + q.key.join(q.kind === "Put in order" ? " → " : " + ")}
                      </strong>
                      <p className="my-2">{q.fact}</p>
                      <a
                        className="underline text-white/70"
                        href={sources[q.source][1]}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {sources[q.source][0]} ↗
                      </a>
                    </div>
                  )}
                  <button
                    className={primary + " w-full"}
                    disabled={picks.length !== q.key.length || !picks[0]?.trim()}
                  >
                    {!locked ? "Lock in" : index === 14 ? "Reveal my fan pass" : "Next question"}
                    <ArrowRight />
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
