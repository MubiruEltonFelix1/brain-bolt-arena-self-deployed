import { BoltCoach } from "./BoltCoach";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, Flame, Trophy, History } from "lucide-react";
import { PlayerProgress, LevelCard } from "@/components/PlayerProgress";
import { MyLeagueRow } from "@/components/league/my-league-row";
import { getMyLeagues } from "@/lib/leagues/api";
import { useAuthUser } from "@/hooks/use-auth-user";
import { authSearch } from "@/lib/return-intent";
import { supabase } from "@/integrations/supabase/client";
import type { CompetitionRow } from "@/lib/player-stats";
import type { ArenaListItem } from "@/lib/arena";
import { dailyPlan, dayNumber, guestHistory, type Finish } from "@/lib/daily";
import { QuizGrid } from "./Discovery";
import { ChallengeHistory } from "./PlayHub";

async function activity(owner?: string) {
  const rows: CompetitionRow[] = [];
  const missing: string[] = [];
  if (!owner) return { rows, missing, runs: guestHistory().reverse() };
  for (let i = 0; ; i += 200) {
    const { data, error } = await supabase
      .from("competition_results")
      .select(
        "id,session_id,quiz_id,final_score,final_rank,total_participants,accuracy_percentage,completed_at",
      )
      .eq("profile_id", owner)
      .order("completed_at", { ascending: false })
      .order("id", { ascending: false })
      .range(i, i + 199);
    if (error) throw error;
    for (const r of data) {
      if (r.accuracy_percentage == null) missing.push(r.id);
      rows.push({
        ...r,
        quiz_title: "",
        session_id: r.session_id ?? "",
        accuracy_percentage: Number(r.accuracy_percentage ?? 0),
      });
    }
    if (data.length < 200) break;
  }
  const runs: Finish[] = rows
    .filter((r) => !r.session_id)
    .map((r) => ({
      id: r.quiz_id,
      score: r.final_score,
      day: dayNumber(Date.parse(r.completed_at)),
    }));
  return { rows, missing, runs };
}
export function MyArena({ items, saved }: { items: ArenaListItem[]; saved: ArenaListItem[] }) {
  const { user, status, retry } = useAuthUser();
  const owner = user?.id;
  const history = useQuery({
    queryKey: ["my-arena", owner ?? "guest"],
    queryFn: () => activity(owner),
    enabled: status !== "loading" && status !== "error",
  });
  const leagues = useQuery({
    queryKey: ["arena", "my-leagues", owner],
    queryFn: getMyLeagues,
    enabled: !!owner,
  });
  if (status === "loading") return <p role="status">Loading My Arena…</p>;
  if (status === "error") return <button onClick={retry}>Retry account check</button>;
  const missing = new Set(history.data?.missing);
  const runs = history.data?.runs ?? [];
  const bests = new Map<string, number>();
  for (const run of runs) bests.set(run.id, Math.max(run.score, bests.get(run.id) ?? run.score));
  const lookup = new Map(items.map((q) => [q.id, q]));
  const recent = [...bests.keys()].flatMap((id) => lookup.get(id) ?? []);
  const strongest = [...recent].sort((a, b) => bests.get(b.id)! - bests.get(a.id)!);
  const plan = dailyPlan(items, runs, dayNumber());
  return (
    <div className="space-y-8">
      <div
        className={owner && history.data ? "grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-4" : ""}
      >
        <section className="rounded-3xl bg-linear-to-br from-indigo-950 via-[#09233a] to-teal-950 border border-white/10 p-5 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="font-display font-black tracking-tight text-4xl sm:text-6xl uppercase italic">
              My <span className="text-volt">Arena</span>
            </h2>
            {owner ? (
              <Link to="/profile" className="font-bold text-cyan-200 py-3">
                Player passport →
              </Link>
            ) : (
              <Link
                to="/auth"
                search={authSearch("/arena?tab=me")}
                className="rounded-xl bg-volt text-black font-bold px-4 py-3"
              >
                Sign in to track XP
              </Link>
            )}
          </div>
          {!owner && (
            <p className="text-sm text-white/80">
              Guest results and bookmarks stay in this browser. Sign in to see your account progress
              and leagues.
            </p>
          )}
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {(
              [
                [Flame, "Day streak", history.data ? plan.streak : "—"],
                [History, "Quizzes played", history.data ? bests.size : "—"],
                [
                  Trophy,
                  "Best score",
                  history.data ? Math.max(0, ...bests.values()).toLocaleString() : "—",
                ],
              ] as const
            ).map(([Icon, label, value]) => {
              return (
                <div key={String(label)} className="rounded-2xl bg-black/25 py-4 text-center">
                  <Icon className="mx-auto text-volt" size={20} />
                  <strong className="block text-xl sm:text-3xl py-1 tabular-nums">
                    {String(value)}
                  </strong>
                  <span className="block text-xs sm:text-sm text-white/75">{String(label)}</span>
                </div>
              );
            })}
          </div>
          {history.isError && (
            <button className="text-volt" onClick={() => void history.refetch()}>
              Couldn’t load results. Retry
            </button>
          )}
        </section>
        {owner && history.data && <LevelCard rows={history.data.rows} />}
      </div>
      {history.data && (
        <BoltCoach
          key={owner ?? "guest"}
          items={items}
          rows={history.data.rows.filter((r) => !missing.has(r.id))}
          played={[...bests.keys()]}
          streak={plan.streak}
        />
      )}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex gap-2 font-bold text-xl items-center">
            <Bookmark size={19} className="text-volt" />
            Saved quizzes
          </h2>
          <Link
            to="/arena"
            search={{ tab: "saved" }}
            className="text-volt text-sm font-semibold py-3"
          >
            View all ({saved.length})
          </Link>
        </div>
        {saved.length ? (
          <QuizGrid items={saved.slice(0, 4)} personalBests={bests} />
        ) : (
          <p className="text-sm text-foreground/70">
            Bookmark a quiz in{" "}
            <Link to="/arena" className="text-volt">
              Discover
            </Link>{" "}
            to keep it here.
          </p>
        )}
      </section>
      {recent.length > 0 ? (
        <QuizGrid title="Recently played" items={recent} personalBests={bests} />
      ) : (
        history.data && (
          <Link to="/arena" className="block rounded-2xl p-5 bg-card text-volt">
            Explore quizzes to start your recent history →
          </Link>
        )
      )}
      {strongest.length > 0 && (
        <details>
          <summary className="font-bold text-xl cursor-pointer py-3">Personal bests</summary>
          <QuizGrid items={strongest} personalBests={bests} />
        </details>
      )}
      {owner && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <ChallengeHistory owner={owner} />
            <section className="min-w-0 rounded-3xl border border-white/10 p-3 sm:p-4 bg-card space-y-3">
              <h2 className="text-xl font-bold">My leagues</h2>
              {leagues.isError ? (
                <button onClick={() => void leagues.refetch()}>Retry leagues</button>
              ) : (
                leagues.data?.map((l) => <MyLeagueRow key={l.league_id} league={l} />)
              )}
              <Link to="/arena" search={{ tab: "leagues" }} className="block py-3 text-volt">
                Browse leagues →
              </Link>
            </section>
          </div>
          {history.data && <PlayerProgress hideLevel rows={history.data.rows} />}
        </>
      )}
    </div>
  );
}
