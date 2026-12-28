import { MachineBanner } from "./MachineMatch";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Swords, Trophy, GraduationCap } from "lucide-react";
import {
  modes,
  primary,
  panel,
  message,
  request,
  type Game,
  type Board,
  type Mode,
} from "@/lib/bolt-play";
import { useAuthUser } from "@/hooks/use-auth-user";
import { authSearch } from "@/lib/return-intent";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
export function PlayHub() {
  const { user, loading, status, retry } = useAuthUser();
  return (
    <div className="space-y-6">
      <MachineBanner />
      <Link
        to="/arena"
        search={{ tab: "training" }}
        className="flex items-center gap-3 bg-cyan-400/10 rounded-2xl px-5 py-4 text-cyan-200 font-bold"
      >
        <GraduationCap /> Training Arena <span className="ml-auto text-sm">Practice →</span>
      </Link>
      {loading ? (
        <p role="status">Checking account…</p>
      ) : status === "error" ? (
        <button className={primary} onClick={retry}>
          Retry sign-in check
        </button>
      ) : user ? (
        <Hub key={user.id} />
      ) : (
        <section className={panel + " text-center py-14"}>
          <Swords className="mx-auto text-volt" size={48} />
          <h2 className="font-display text-5xl italic uppercase">BrainBolt Play</h2>
          <p>Play a friend, find a ranked rival or race the clock in Blitz and Survival.</p>
          <Link to="/auth" search={authSearch("/bolt/play")} className={primary}>
            Sign in to play
          </Link>
        </section>
      )}
    </div>
  );
}
export function ChallengeHistory({ owner }: { owner: string }) {
  const games = useQuery({
    queryKey: ["bolt", "recent", owner],
    queryFn: () => request<Board>("quick_board"),
    retry: 1,
  });
  if (games.isError)
    return (
      <button onClick={() => void games.refetch()} className="text-volt">
        Retry challenge history
      </button>
    );
  return <RecentGames data={games.data} />;
}
function RecentGames({ data }: { data?: Board }) {
  return (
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
        <h2 className="text-5xl sm:text-7xl font-display italic uppercase">
          BrainBolt <span className="text-volt">Play</span>
        </h2>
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
        <RecentGames data={data} />
      </div>
    </div>
  );
}
