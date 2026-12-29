import { Link } from "@tanstack/react-router";
import { playBaraka } from "@/lib/api/baraka.functions";
import { Board, FanPass } from "@/components/BarakaPass";
import { MapPicker } from "@/components/MapPicker";
import { OrderingBoard } from "@/components/OrderingBoard";
import { useState, useEffect, useRef } from "react";
import { Trophy, ArrowRight, Ticket, Check, Headphones } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { type Run, poster, rounds, sources, feature } from "@/lib/baraka";

const primary =
  "flex items-center justify-center gap-4 bg-[#ffcd78] text-black min-h-14 rounded-xl px-6 font-bold hover:bg-white disabled:opacity-40";
const small = "font-mono text-xs tracking-widest uppercase text-[#ffcd78]";
export function SpotlightGame({
  rewind: year = false,
  premier = false,
}: {
  rewind?: boolean;
  premier?: boolean;
}) {
  const rewind = year || premier;
  const [run, update] = useState<Run>(),
    [board, show] = useState<Run>(),
    [done, finish] = useState(false);
  const [picks, set] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [left, tick] = useState(0);
  const guard = useRef(false);
  const index = run?.index ?? -1,
    q = done ? undefined : run?.question,
    reveal = run?.reveal,
    locked = !!reveal,
    score = run?.score ?? 0;
  const total = run?.total ?? board?.total ?? feature.question_count;
  const required =
    q?.kind === "Pick two" || q?.kind === "Map pin"
      ? 2
      : q?.kind === "Put in order" || q?.kind === "Match"
        ? q.options.length
        : 1;
  useEffect(() => {
    playBaraka({ data: { action: "board", rewind: year, premier } })
      .then(show)
      .catch(() => warn("Leaderboard offline. Try starting again."));
  }, [year, premier]);
  async function send(action: "answer" | "next" | "start", answers: string[] = []) {
    if (guard.current) return;
    guard.current = true;
    wait(true);
    warn("");
    try {
      const move = { run: run?.run ?? "", index };
      const r = await playBaraka({
        data:
          action === "start"
            ? { action, rewind: year, premier }
            : action === "answer"
              ? { action, rewind: year, premier, ...move, picks: answers }
              : { action, rewind: year, premier, ...move },
      });
      if (action !== "answer") {
        set(["Match", "Put in order"].includes(r.question.kind) ? r.question.options : []);
        window.scrollTo(0, 0);
      }
      finish(false);
      update(r);
      tick(Math.ceil(r.remaining / 1000));
    } catch {
      warn("Connection interrupted. Retry, or reload to restart this edition.");
    } finally {
      guard.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (!run || run.reveal) return;
    const end = Date.now() + run.remaining;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      tick(s);
      if (!s) {
        clearInterval(timer);
        void send("answer", []);
      }
    }, 150);
    return () => clearInterval(timer);
  }, [run]);
  function submit() {
    if (!run) return;
    if (locked && index === total - 1) {
      finish(true);
      window.scrollTo(0, 0);
    } else if (locked) void send("next");
    else void send("answer", left > 0 ? picks : []);
  }
  return (
    <>
      <SiteNav />
      <main className="min-h-screen bg-[#030c16] text-white px-3 pb-28 pt-1 sm:pt-4 sm:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-center mb-4 text-xs font-bold">
            <Link to="/arena" className="py-2">
              ← Arena
            </Link>
            <span className={small}>
              BrainBolt / Spotlight {premier ? "03" : rewind ? "02" : "01"}
            </span>
          </div>
          <section className="relative isolate overflow-hidden rounded-3xl border border-white/15 bg-[#061526]">
            <img
              src={premier ? "/premier.jpg" : rewind ? "/rewind.webp" : poster}
              alt=""
              className={
                premier
                  ? "absolute -z-20 object-cover object-[65%_center] top-0 right-0 w-full md:w-[65%] md:h-full " +
                    (q ? "opacity-10 md:opacity-70 h-full" : "h-[min(68vw,340px)]")
                  : rewind
                    ? "absolute -z-20 object-contain top-0 right-0 md:w-[55%] md:h-full w-full " +
                      (q
                        ? "opacity-10 md:opacity-70 h-full"
                        : "h-[min(68vw,340px)] object-cover object-[50%_32%] md:object-contain md:h-full")
                    : "absolute -z-20 object-cover object-[62%_18%] top-0 right-0 md:w-[64%] md:h-full w-full " +
                      (q ? "opacity-20 h-full md:opacity-90" : "h-[56%]")
              }
            />
            <div
              className={
                rewind
                  ? "absolute inset-0 -z-10 bg-[linear-gradient(0deg,#061526_55%,transparent_83%)] md:bg-gradient-to-r md:via-[#061526]/30"
                  : "absolute inset-0 -z-10 bg-[linear-gradient(0deg,#061526_45%,transparent_78%)] md:bg-[linear-gradient(90deg,#061526_36%,transparent_77%)]"
              }
            />
            <div
              className={
                "md:w-[55%] p-5 sm:p-9 md:p-12 md:min-h-[610px] flex flex-col justify-center gap-3 md:gap-5 " +
                (index < 0 && rewind
                  ? "pt-[min(60vw,312px)] md:pt-12"
                  : index < 0
                    ? "pt-[clamp(175px,52vw,365px)] sm:pt-96 md:pt-12"
                    : "")
              }
            >
              {error && <p role="alert">{error}</p>}
              {!run ? (
                <>
                  <div className={small}>
                    {premier ? (
                      <Trophy className="inline mr-2" size={17} />
                    ) : (
                      <Headphones className="inline mr-2" size={17} />
                    )}{" "}
                    {premier
                      ? "Football • 2026 in review"
                      : rewind
                        ? "2026 REWIND • Year in review"
                        : "The ultimate fan challenge"}
                  </div>
                  <h1
                    className={
                      "font-display font-bold uppercase leading-[.97] -skew-x-6 " +
                      (rewind
                        ? "text-[min(10vw,3.6rem)] md:text-[min(5.9vw,4.9rem)]"
                        : "text-[clamp(4rem,16vw,7.6rem)] md:text-[clamp(5rem,9vw,7.6rem)]")
                    }
                  >
                    {premier ? (
                      <>
                        Premier
                        <br />
                        League <span className="text-rose-300">2026</span>
                      </>
                    ) : rewind ? (
                      <>
                        Were you
                        <br />
                        <span className="text-yellow-300">even online?</span>
                      </>
                    ) : (
                      <>
                        Joshua
                        <br />
                        <span className="text-[#83eaff]">Baraka</span>
                      </>
                    )}
                  </h1>
                  <p className="text-base md:text-lg max-w-sm">
                    {premier ? (
                      "Two seasons. One calendar year. From the Manchester derby to Boxing Day weekend, how much do you remember? Double points at the final whistle."
                    ) : rewind ? (
                      "From Kampala to the Moon. Music, sport, film and tech. Double points on the final timeline."
                    ) : (
                      <>
                        You know the hits. Do you know the stories behind them? Get every answer
                        right to earn Baraka Royalty.
                      </>
                    )}
                  </p>
                  <div className="border-y border-dashed border-white/30 py-3 flex gap-3 items-center text-sm">
                    <Ticket className="text-[#ffcd78] shrink-0" />
                    {total} {total === 1 ? "question" : "questions"} · Timed challenge
                  </div>
                  <button
                    className={primary}
                    disabled={busy || (rewind && !board?.total)}
                    onClick={() => send("start")}
                  >
                    {rewind && !board?.total ? (
                      board ? (
                        "Coming soon"
                      ) : (
                        "Checking edition…"
                      )
                    ) : (
                      <>
                        Start the challenge <ArrowRight />
                      </>
                    )}
                  </button>
                  <p className="text-xs text-white/70">
                    {rewind
                      ? "No sign-in · Your best score counts on the leaderboard"
                      : "Timed · Anonymous fan number · No sign-in · Unofficial fan quiz"}
                  </p>
                </>
              ) : !q ? (
                <div aria-live="polite" className="space-y-5">
                  <FanPass run={run} />
                  <button
                    className={primary + " w-full"}
                    disabled={busy}
                    onClick={() => send("start")}
                  >
                    Play again <ArrowRight />
                  </button>
                </div>
              ) : (
                <form
                  key={index}
                  className="space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <div className="flex justify-between gap-2 text-sm">
                    <span className={small}>
                      {rewind
                        ? q.points === 2
                          ? "Double points"
                          : premier
                            ? [
                                "Derby days",
                                "Comeback kings",
                                "The run-in",
                                "Back in action",
                                "Stoppage time",
                              ][Math.floor(index / 3)]
                            : "2026 Rewind"
                        : total === 15
                          ? rounds[Math.floor(index / 3)]
                          : "Fan challenge"}
                    </span>
                    <span>
                      {score} {rewind ? "points" : "correct"}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {Array.from({ length: total }).map((_, i) => (
                      <div
                        key={i}
                        className={
                          "flex-1 h-1 rounded " + (i <= index ? "bg-cyan-200" : "bg-white/20")
                        }
                      />
                    ))}
                  </div>
                  <p className="text-sm text-cyan-200">
                    {index + 1} / {total} · {q.image ? "Picture round" : q.kind}
                    <strong
                      role="timer"
                      className={
                        "float-right tabular-nums " + (left <= 5 ? "text-orange-300" : "text-white")
                      }
                    >
                      {locked ? "Locked" : left + "s"}
                    </strong>
                  </p>
                  <h1 aria-live="polite" className="font-bold text-2xl sm:text-3xl">
                    {q.prompt}
                  </h1>
                  {q.image && (
                    <img
                      key={q.image}
                      src={q.image}
                      alt="Mystery photo"
                      className="w-full h-44 sm:h-56 object-contain bg-black/40 rounded-2xl"
                    />
                  )}
                  <div className="grid gap-2">
                    {q.kind === "Map pin" ? (
                      <div className="isolate">
                        <MapPicker
                          center={[0, 33]}
                          zoom={5}
                          height={235}
                          disabled={locked || busy}
                          onPick={(x, y) => set([String(x), String(y)])}
                          guess={picks.length ? { lat: +picks[0], lng: +picks[1] } : null}
                          correct={reveal ? { lat: +reveal.key[0], lng: +reveal.key[1] } : null}
                        />
                      </div>
                    ) : q.kind === "Match" || q.kind === "Put in order" ? (
                      <div className="flex gap-2">
                        {q.targets && (
                          <div className="grid">
                            {q.targets.map((t, i) => (
                              <span className="self-center text-xs text-cyan-200" key={i}>
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <OrderingBoard
                            disabled={locked || busy}
                            items={picks.map((label) => ({ label, id: label }))}
                            onReorder={(rows) => set(rows.map((r) => r.label))}
                          />
                        </div>
                      </div>
                    ) : q.options.length ? (
                      q.options.map((o) => {
                        const chosen = picks.includes(o);
                        return (
                          <button
                            type="button"
                            key={o}
                            disabled={locked || busy}
                            aria-pressed={chosen}
                            className={
                              "rounded-xl border px-4 py-3 flex gap-3 items-center text-left font-semibold " +
                              (chosen
                                ? "bg-cyan-200 text-slate-950 border-cyan-200"
                                : "bg-[#0c2036] border-white/20 enabled:hover:border-cyan-200")
                            }
                            onClick={() =>
                              set(
                                required === 1
                                  ? [o]
                                  : chosen
                                    ? picks.filter((x) => x !== o)
                                    : picks.length < required
                                      ? [...picks, o]
                                      : picks,
                              )
                            }
                          >
                            <span className="size-6 rounded-full border grid place-items-center">
                              {chosen && <Check size={16} />}
                            </span>
                            {o}
                          </button>
                        );
                      })
                    ) : (
                      <input
                        aria-label="Your answer"
                        disabled={locked || busy}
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
                  {reveal && (
                    <div role="status" className="p-4 rounded-xl bg-black/50 text-sm">
                      <strong className={reveal.win ? "text-cyan-200" : "text-[#ffcd78]"}>
                        {reveal.win
                          ? "Spot on!"
                          : (reveal.expired ? "Time’s up · " : "Answer · ") +
                            reveal.key.join(q.kind === "Put in order" ? " → " : " + ")}
                      </strong>
                      <p className="my-2">{reveal.fact}</p>
                      {!rewind && (
                        <a
                          className="underline text-white/70"
                          href={sources[reveal.source][1]}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {sources[reveal.source][0]} ↗
                        </a>
                      )}
                    </div>
                  )}
                  <button
                    className={primary + " w-full"}
                    disabled={
                      busy ||
                      (!locked && left > 0 && (picks.length !== required || !picks[0]?.trim()))
                    }
                  >
                    {busy
                      ? "Please wait…"
                      : !locked
                        ? left
                          ? "Lock in"
                          : "Submit timeout"
                        : index === total - 1
                          ? rewind
                            ? "Reveal my scorecard"
                            : "Reveal my fan pass"
                          : "Next question"}
                    <ArrowRight />
                  </button>
                </form>
              )}
            </div>
          </section>
          {done && run ? <Board run={run} /> : !run && board?.total ? <Board run={board} /> : null}
        </div>
      </main>
    </>
  );
}
