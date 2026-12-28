import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Swords, Zap, Heart, Users, Trophy, ArrowLeft, Copy, Timer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/hooks/use-auth-user";
import { authSearch } from "@/lib/return-intent";
import { toast } from "sonner";

export const Route = createFileRoute("/bolt/$room")({
  component: Play,
  head: () => ({ meta: [{ title: "BrainBolt Play · Duels, Blitz & Survival" }] }),
});
const modes = {
  quick: {
    title: "Quick match",
    description: "Find a rival for a ranked Bolt Duel. Five questions, 60 seconds.",
    icon: Swords,
    art: "/arena/knight.webp",
  },
  friend: {
    title: "Challenge a friend",
    description: "Share a private link. Same five questions, no ranking pressure.",
    icon: Users,
    art: "/arena/web.webp",
  },
  blitz: {
    title: "Blitz",
    description: "30 seconds. Answer as many as you can before time runs out.",
    icon: Zap,
    art: "/arena/pole.webp",
  },
  survival: {
    title: "Survival",
    description: "Three lives. Each mistake costs one. Last up to 90 seconds.",
    icon: Heart,
    art: "/arena/photos/space.webp",
  },
};
type Mode = keyof typeof modes;
type Game = {
  id: string;
  mode: Mode;
  status: "waiting" | "invite" | "expired" | "ready" | "playing" | "done" | "pending";
  points: number;
  opponent: number | null;
  step: number;
  total: number;
  lives: number;
  remaining: number;
  countdown: number;
  correct: boolean | null;
  question?: { text: string; options: string[] };
};
type Board = {
  board: { name: string; value: number; rank: number; me: boolean }[];
  recent: { id: string; mode: Mode; live: boolean }[];
};
const home = { room: "play" };
const primary =
  "min-h-12 rounded-xl px-5 bg-volt text-black font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60";
const panel = "rounded-3xl bg-[#0a1a2a] border border-white/10 p-5 sm:p-7 space-y-5";

async function request<T>(action: string, game?: string, step?: number, choice?: number) {
  const { data, error } = await supabase.rpc("bolt_play", { action, game, step, choice });
  if (error) throw new Error(error.message);
  return data as T;
}
function message(e: unknown) {
  const text = e instanceof Error ? e.message : "";
  if (text === "Finish your current duel first") return text;
  if (text === "Arena closed") return "The Arena is temporarily closed.";
  if (text === "Invitation unavailable" || text === "Game unavailable")
    return "This game is private, full or no longer available.";
  if (text === "Insufficient questions")
    return "There aren’t enough published questions to start a game.";
  return "Couldn’t connect to Play. Try again.";
}
function Play() {
  const { room } = Route.useParams();
  const { user, loading, status, retry } = useAuthUser();
  const hub = room === "play";
  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-8 pb-24">
      <nav className="flex items-center justify-between py-5">
        {hub ? (
          <Link to="/arena" className="flex items-center gap-2 min-h-11">
            <ArrowLeft size={18} />
            Arena
          </Link>
        ) : (
          <Link to="/bolt/$room" params={home} className="flex items-center gap-2 min-h-11">
            <ArrowLeft size={18} /> Play home
          </Link>
        )}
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
          <h1 className="text-5xl font-display uppercase italic">
            {hub ? "BrainBolt Play" : "Bolt Duel"}
          </h1>
          <p>
            {hub
              ? "Play a friend, find a ranked rival or race the clock in Blitz and Survival."
              : "Sign in to open this game. You’ll see the invitation before joining."}
          </p>
          <Link to="/auth" search={authSearch("/bolt/" + room)} className={primary}>
            Sign in to play
          </Link>
          <Link to="/training" className="block text-cyan-200">
            Practice without an account
          </Link>
        </section>
      ) : hub ? (
        <Hub key={user.id} />
      ) : (
        <Match key={user.id + room} id={room} />
      )}
    </main>
  );
}
function Hub() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Exclude<Mode, "friend">>("quick");
  const [data, setData] = useState<Board>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setData(undefined);
    request<Board>(tab + "_board")
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [tab, attempt]);
  async function start(mode: Mode) {
    if (busy) return;
    setBusy(true);
    try {
      const g = await request<Game>(mode);
      await navigate({ to: "/bolt/$room", params: { room: g.id } });
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-5xl sm:text-7xl font-display italic uppercase">
          BrainBolt <span className="text-volt">Play</span>
        </h1>
        <p className="mt-3 text-slate-300">
          100 points per correct answer. Every round uses multiple choice from Arena.
        </p>
      </header>
      <div className="grid sm:grid-cols-2 gap-4">
        {(Object.keys(modes) as Mode[]).map((id) => {
          const { title, description, art, icon: Icon } = modes[id];
          return (
            <button
              key={id}
              disabled={busy}
              onClick={() => start(id)}
              className="relative isolate overflow-hidden text-left rounded-3xl p-6 border border-white/10 hover:border-volt focus-visible:outline-volt disabled:opacity-60"
            >
              <img alt="" className="absolute size-full inset-0 object-cover -z-20" src={art} />
              <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#031225] via-[#031225]/85 to-[#031225]/35" />
              <span className="flex items-center gap-2 text-volt text-xs uppercase font-bold tracking-widest">
                <Icon size={20} />
                {id === "quick" || id === "friend" ? "Bolt Duels" : "Solo ranked"}
              </span>
              <span className="block mt-5 font-display text-3xl uppercase italic">{title}</span>
              <span className="block mt-2 max-w-xs text-sm text-slate-200">{description}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <button className="text-volt" onClick={() => retry((n) => n + 1)}>
          {error} Retry
        </button>
      )}
      <div className="grid md:grid-cols-[1.5fr_1fr] gap-4">
        <section className={panel}>
          <h2 className="font-bold flex items-center gap-2 text-xl">
            <Trophy className="text-amber-300" />
            Ranked leaders
          </h2>
          <div className="flex gap-2 flex-wrap">
            {(["quick", "blitz", "survival"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={v === tab}
                onClick={() => setTab(v)}
                className="rounded-full px-3 min-h-11 bg-white/5 aria-pressed:bg-volt aria-pressed:text-black font-bold text-sm"
              >
                {v === "quick" ? "Duels" : modes[v].title}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-300">
            {tab === "quick"
              ? "All-time quick match wins. Draws don’t count."
              : "Best score per player, all time."}
          </p>
          {data?.board.map((r, i) => (
            <div key={i} className={"flex gap-3 items-center " + (r.me ? "text-volt" : "")}>
              <strong>#{r.rank}</strong>
              <span className="flex-1 truncate">
                {r.name}
                {r.me ? " (you)" : ""}
              </span>
              <strong>
                {r.value} {tab === "quick" ? "wins" : "pts"}
              </strong>
            </div>
          ))}
          {data && !data.board.length && <p>Be the first to rank.</p>}
        </section>
        <section className={panel}>
          <h2 className="text-xl font-bold">Recent games</h2>
          {data?.recent.map((g) => (
            <Link
              key={g.id}
              to="/bolt/$room"
              params={{ room: g.id }}
              className="flex justify-between gap-2 min-h-11 text-sm"
            >
              {modes[g.mode].title}
              <span className="text-volt">{g.live ? "Open" : "Result"} →</span>
            </Link>
          ))}
          {data && !data.recent.length && (
            <p className="text-slate-300">Your last five games will appear here.</p>
          )}
        </section>
      </div>
    </div>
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
          await navigate({ to: "/bolt/$room", params: home });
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
              <Link className={primary} to="/bolt/$room" params={home}>
                Back to Play
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
