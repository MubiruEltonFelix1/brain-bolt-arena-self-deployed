import { createFileRoute, redirect, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Timer, Swords } from "lucide-react";
import { useAuthUser } from "@/hooks/use-auth-user";
import { authSearch } from "@/lib/return-intent";
import { toast } from "sonner";
import { modes, primary, panel, message, request, type Game } from "@/lib/bolt-play";
export const Route = createFileRoute("/bolt/$room")({
  beforeLoad: ({ params }) => {
    if (params.room === "play")
      throw redirect({ to: "/arena", search: { tab: "play" }, replace: true });
  },
  component: Play,
  head: () => ({ meta: [{ title: "BrainBolt Play · Duels, Blitz & Survival" }] }),
});
function Play() {
  const { room } = Route.useParams();
  const { user, loading, status, retry } = useAuthUser();

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-8 pb-24">
      <nav className="flex items-center justify-between py-5">
        <Link to="/arena" search={{ tab: "play" }} className="flex items-center gap-2 min-h-11">
          <ArrowLeft size={18} /> Play home
        </Link>
        <span className="font-display text-2xl italic text-volt">BRAINBOLT</span>
      </nav>
      {loading ? (
        <p role="status">Checking account…</p>
      ) : status === "error" ? (
        <button className={primary} onClick={retry}>
          Retry sign-in check
        </button>
      ) : !user ? (
        <section className={panel + " text-center py-14"}>
          <Swords className="mx-auto text-volt" size={48} />
          <h1 className="text-5xl font-display uppercase italic">Bolt Duel</h1>
          <p>Sign in to open this game. You’ll see the invitation before joining.</p>
          <Link to="/auth" search={authSearch("/bolt/" + room)} className={primary}>
            Sign in to play
          </Link>
          <Link to="/training" className="block text-cyan-200">
            Practice without an account
          </Link>
        </section>
      ) : (
        <Match key={user.id + room} id={room} />
      )}
    </main>
  );
}
function Match({ id }: { id: string }) {
  const [game, setGame] = useState<Game>();
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const lock = useRef(false);
  const navigate = useNavigate();
  const send = useCallback(
    async function send(action: string, step?: number, choice?: number) {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      setError("");
      try {
        const g = await request<Game>(action, id, step, choice);
        setGame(g);
        setSeconds(Math.ceil(g.status === "ready" ? g.countdown : g.remaining));
        if (action === "answer")
          setFeedback(g.correct == null ? "" : g.correct ? "Correct! +100" : "Missed");
        if (action === "cancel" && g.status === "expired")
          await navigate({ to: "/arena", search: { tab: "play" } });
      } catch (e) {
        setError(message(e));
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [id, navigate],
  );
  useEffect(() => {
    void send("read");
  }, [send]);
  useEffect(() => {
    if (!game || error || ["done", "expired", "invite"].includes(game.status)) return;
    const wait = game.status === "ready" ? game.countdown : game.remaining;
    const deadline = Date.now() + wait * 1000;
    const tick = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      150,
    );
    const poll = game.status === "waiting" || game.status === "pending";
    const timer = setTimeout(
      () => void send("read"),
      Math.min(wait * 1000 + 50, poll ? 1500 : Infinity),
    );
    const resume = () => {
      if (!document.hidden) void send("read");
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [game, error, send]);
  if (error)
    return (
      <div role="alert" className={panel}>
        <p>{error}</p>
        <button className={primary} onClick={() => send("read")}>
          Retry
        </button>
      </div>
    );
  if (!game) return <p role="status">Opening game…</p>;
  const g = game;
  const href = window.location.origin + "/bolt/" + id;
  const duel = g.opponent != null;
  return (
    <section className={"mx-auto max-w-2xl " + panel}>
      <h1 className="text-3xl font-display uppercase italic text-volt">
        {modes[g.mode]?.title ?? "Bolt Duel"}
      </h1>
      {g.status === "invite" ? (
        <>
          <p>Five questions. One minute. Joining starts the countdown for both players.</p>
          <button disabled={busy} className={primary} onClick={() => send("join")}>
            Accept duel
          </button>
        </>
      ) : g.status === "expired" ? (
        <p>This match expired. Start another from Play home.</p>
      ) : (
        <>
          {g.status !== "done" && (
            <div className="flex items-center gap-3 font-bold flex-wrap">
              <Timer size={18} />
              {seconds}s {g.points != null && <span>{g.points} pts</span>}
              {g.mode === "survival" && <span className="text-rose-300">{g.lives} lives</span>}
            </div>
          )}
          {g.status === "waiting" && (
            <>
              <p>
                {g.mode === "friend"
                  ? "Send this link to one friend. Stay here for the countdown."
                  : "Finding an opponent. Stay here until the match starts."}
              </p>
              {g.mode === "friend" && (
                <>
                  <input
                    readOnly
                    aria-label="Duel link"
                    value={href}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-xl p-3 bg-black/30"
                  />
                  <div className="flex gap-4 flex-wrap">
                    <button
                      className={primary}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(href);
                          toast.success("Link copied");
                        } catch {
                          toast.error("Select the link to copy it manually");
                        }
                      }}
                    >
                      <Copy size={18} />
                      Copy link
                    </button>
                    <a
                      className="inline-flex items-center text-emerald-300 font-bold"
                      target="_blank"
                      rel="noreferrer"
                      href={
                        "https://wa.me/?text=" +
                        encodeURIComponent("Join my BrainBolt duel! " + href)
                      }
                    >
                      WhatsApp
                    </a>
                  </div>
                </>
              )}
              <button
                className="min-h-11 text-slate-300"
                disabled={busy}
                onClick={() => send("cancel")}
              >
                {g.mode === "friend" ? "Cancel invitation" : "Cancel search"}
              </button>
            </>
          )}
          {g.status === "ready" && (
            <p role="status" className="text-center font-display italic text-5xl py-10">
              Get ready… {seconds}
            </p>
          )}
          {g.status === "playing" && g.question && (
            <>
              <div className="flex justify-between gap-2">
                <span>
                  Question {g.step + 1} / {g.total}
                </span>
                <span role="status" className="text-cyan-200">
                  {feedback}
                </span>
              </div>
              <h2 className="font-bold text-2xl break-words">{g.question.text}</h2>
              <div key={g.step} className="grid sm:grid-cols-2 gap-3">
                {g.question.options.map((option, i) => (
                  <button
                    key={i}
                    disabled={busy || seconds <= 0}
                    onClick={() => send("answer", g.step, i)}
                    className="min-h-20 p-4 bg-white/5 border border-white/15 hover:border-volt rounded-xl text-left font-bold break-words disabled:opacity-60"
                  >
                    <span className="text-volt mr-3">{String.fromCharCode(65 + i)}</span>
                    {option}
                  </button>
                ))}
              </div>
            </>
          )}
          {g.status === "pending" && (
            <p role="status">Your answers are in. Waiting for your opponent…</p>
          )}
          {g.status === "done" && (
            <div className="text-center space-y-5">
              <p className="text-4xl uppercase italic font-display">
                {duel
                  ? g.points === g.opponent
                    ? "Draw"
                    : g.points > Number(g.opponent)
                      ? "You won!"
                      : "Opponent wins"
                  : "Run complete"}
              </p>
              <p className="text-3xl text-volt font-bold">
                {g.points} pts {duel && " vs " + g.opponent + " pts"}
              </p>
              <p>
                {g.points / 100} correct · {g.step} answered
              </p>
              <Link className={primary} to="/arena" search={{ tab: "play" }}>
                Back to Play
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
