import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { HostShell } from "@/components/host-shell";
import { SkeletonList } from "@/components/EmptyState";
import { useAuthUser } from "@/hooks/use-auth-user";
import { toastError } from "@/lib/errors";
import { StandingsTable } from "@/components/league/standings-table";
import { MatchdayList } from "@/components/league/matchday-list";
import { ConfirmAction } from "@/components/league/confirm-action";
import { SeasonCard } from "@/components/league/season-card";
import { MatchdayPanel } from "@/components/league/matchday-panel";
import { LeagueCodeCard } from "@/components/league/league-code-card";
import { RegistrantsPanel } from "@/components/league/registrants-panel";
import { QuizSchedule, type LeagueQuiz } from "@/components/league/quiz-schedule";
import {
  getLeagueMatchdays,
  getLeaguePublic,
  type LeagueMatchday,
  type LeaguePublic,
} from "@/lib/leagues/api";
import { LEAGUE_STAGE_LABEL, type LeagueStatus } from "@/lib/leagues/season";

export const Route = createFileRoute("/leagues/$id/manage")({
  component: ManageLeague,
});

type LeagueVisibility = "public" | "private";
export type LeagueRow = {
  id: string;
  name: string;
  description: string | null;
  season: string | null;
  owner_principal_id: string;
  status: LeagueStatus;
  visibility: LeagueVisibility;
  start_date: string | null;
  end_date: string | null;
  cover_image_url: string | null;
  points_first: number;
  points_second: number;
  points_third: number;
  points_participation: number;
  archived_at: string | null;
};
type Quiz = { id: string; title: string };

const REFRESH_MS = 30_000;

function ManageLeague() {
  const { id } = Route.useParams();
  const { user } = useAuthUser();
  return <Workspace key={id + user?.id} id={id} user={user} />;
}

const sections = ["Overview", "Matchdays", "Players", "Standings", "Settings"] as const;
function Workspace({ id, user }: { id: string; user: ReturnType<typeof useAuthUser>["user"] }) {
  const navigate = useNavigate();
  const [section, select] = useState<(typeof sections)[number]>("Overview");
  const [failed, setFailed] = useState(false);
  const overview = section === "Overview";
  const games = section === "Matchdays";

  const [league, setLeague] = useState<LeagueRow | null>(null);
  const [info, setInfo] = useState<LeaguePublic | null>(null);
  const [matchdays, setMatchdays] = useState<LeagueMatchday[]>([]);
  const [leagueQuizzes, setLeagueQuizzes] = useState<LeagueQuiz[]>([]);
  const [myQuizzes, setMyQuizzes] = useState<Quiz[]>([]);
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    if (!user) return;
    const { data: l, error } = await supabase
      .from("leagues")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      setFailed(true);
      return;
    }
    // Only the owner manages; everyone else sees the public page.
    if (!l || (user && (l as LeagueRow).owner_principal_id !== user.id)) {
      void navigate({ to: "/leagues/$id", params: { id }, replace: true });
      return;
    }
    try {
      const [pub, md, { data: lq, error: scheduleError }] = await Promise.all([
        getLeaguePublic(id),
        getLeagueMatchdays(id),
        supabase
          .from("league_quizzes")
          .select("id,quiz_id,position,quiz:quizzes(id,title,archived_at)")
          .eq("league_id", id)
          .order("position"),
      ]);
      if (scheduleError) throw scheduleError;
      if (!pub?.is_owner) {
        void navigate({ to: "/leagues/$id", params: { id }, replace: true });
        return;
      }
      setFailed(false);
      setLeague(l as LeagueRow);
      setInfo(pub);
      setMatchdays(md);
      setLeagueQuizzes((lq as unknown as LeagueQuiz[] | null) ?? []);
    } catch {
      setFailed(true);
    }
  }, [id, user, navigate]);

  useEffect(() => {
    if (user) void load();
  }, [load, user]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      const { data } = await supabase
        .from("quizzes")
        .select("id,title")
        .eq("owner_principal_id", user.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false });
      setMyQuizzes((data as Quiz[] | null) ?? []);
    })();
  }, [user?.id]);

  // Games finishing and lobbies opening change most of this page.
  useEffect(() => {
    const ch = supabase
      .channel(`league:${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "competitions", filter: `league_id=eq.${id}` },
        () => {
          void load();
          setReloadKey((k) => k + 1);
        },
      )
      .subscribe();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => {
      clearInterval(t);
      void supabase.removeChannel(ch);
    };
  }, [id, load]);

  function refresh() {
    void load();
    setReloadKey((k) => k + 1);
  }

  async function toggleArchive() {
    if (!league) return;
    const archiving = !league.archived_at;
    const { error } = await supabase
      .from("leagues")
      .update({ archived_at: archiving ? new Date().toISOString() : null } as never)
      .eq("id", id);
    if (error) return toastError(error, { context: "archive league" });
    toast.success(archiving ? "League archived" : "League restored");
    refresh();
  }

  async function deleteLeague() {
    const { error } = await supabase.from("leagues").delete().eq("id", id);
    if (error) return toastError(error, { context: "delete league" });
    toast.success("League deleted");
    void navigate({ to: "/arena", search: { tab: "leagues" } });
  }

  if (failed)
    return (
      <HostShell title="League">
        <div role="alert" className="max-w-xl mx-auto p-8">
          Couldn’t refresh the league.{" "}
          <button className="text-volt font-bold" onClick={refresh}>
            Retry
          </button>
        </div>
      </HostShell>
    );
  if (!league) {
    return (
      <HostShell title="League">
        <div className="max-w-3xl mx-auto px-5 py-10">
          <SkeletonList rows={4} height="h-28" />
        </div>
      </HostShell>
    );
  }

  const effective = info?.effective_status ?? league.status;
  const expiredByDate = effective === "completed" && league.status !== "completed";
  const openMatchday =
    [...matchdays]
      .reverse()
      .find((m) => m.is_matchday && (m.status === "lobby_open" || m.status === "running")) ?? null;
  const playedQuizIds = matchdays.filter((m) => m.status === "completed").map((m) => m.quiz_id);

  return (
    <HostShell title="Manage league">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <div className="flex justify-between items-center text-sm font-bold text-white/70">
          <Link to="/arena" search={{ tab: "leagues" }} className="hover:text-volt">
            ← Arena leagues
          </Link>
          <Link to="/leagues/$id" params={{ id }} className="hover:text-volt">
            Player view →
          </Link>
        </div>
        <header className="overflow-hidden rounded-3xl bg-linear-to-br from-[#18364a] via-[#101f32] to-[#11261f] border border-white/10 relative p-5 sm:p-8">
          {league.cover_image_url && (
            <img
              src={league.cover_image_url}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-15"
            />
          )}
          <div className="relative space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-volt text-xs font-bold tracking-wider uppercase">
                  {league.archived_at ? "Archived" : LEAGUE_STAGE_LABEL[effective]} ·{" "}
                  {league.visibility} {league.season && " · " + league.season}
                </p>
                <h1 className="font-display text-4xl sm:text-6xl uppercase italic break-words mt-2">
                  {league.name}
                </h1>
              </div>
              <button
                className="bg-volt text-black rounded-xl px-4 min-h-11 font-bold"
                onClick={() => select("Players")}
              >
                Invite players
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Players", info?.registered_count, "Registered"],
                  ["Matchdays", leagueQuizzes.length, "Quizzes"],
                  ["Standings", info?.matchdays_played, "Played"],
                ] as const
              ).map(([target, n, label]) => (
                <button
                  key={target}
                  className="bg-black/30 hover:bg-black/50 text-left rounded-xl px-3 py-2"
                  onClick={() => select(target)}
                >
                  <b className="text-2xl block">{n ?? "—"}</b>
                  <span className="text-white/70 text-xs">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </header>
        <nav
          aria-label="League management"
          className="flex overflow-x-auto gap-x-3 sm:gap-x-7 border-b border-white/15"
        >
          {sections.map((item) => (
            <button
              key={item}
              aria-pressed={section === item}
              onClick={() => select(item)}
              className="min-h-11 shrink-0 text-[11px] sm:text-sm font-bold text-white/70 border-b-2 border-transparent aria-pressed:text-volt aria-pressed:border-volt"
            >
              {item}
            </button>
          ))}
        </nav>
        <div className="space-y-6 [&>section]:rounded-2xl [&>section]:border [&>section]:border-white/10 [&>section]:bg-white/[.035] [&>section]:p-4">
          {section === "Settings" && (
            <>
              <button
                onClick={() => setEditing(!editing)}
                aria-expanded={editing}
                className="rounded-xl min-h-11 bg-volt px-5 font-bold text-black"
              >
                {editing ? "Close editor" : "Edit details"}
              </button>
              {editing && (
                <EditLeagueForm
                  league={league}
                  onSaved={() => {
                    setEditing(false);
                    refresh();
                  }}
                />
              )}
            </>
          )}
          {expiredByDate && (
            <div
              role="status"
              className="border border-amber-spark/40 bg-amber-spark/10 px-4 py-3 text-sm text-foreground/80"
            >
              The season ended on {league.end_date}. Extend the end date in Settings → Edit details
              to reopen it.
            </div>
          )}
          {overview && <SeasonCard league={league} effective={effective} onChanged={refresh} />}
          {(overview || games) && !league.archived_at && effective === "active" && (
            <MatchdayPanel
              leagueId={id}
              schedule={leagueQuizzes}
              quizzes={myQuizzes}
              playedQuizIds={playedQuizIds}
              openMatchday={openMatchday}
              livePin={info?.live_pin ?? null}
              onChanged={refresh}
            />
          )}
          {section === "Players" && (
            <>
              {" "}
              <LeagueCodeCard leagueId={id} visibility={league.visibility} />
              <RegistrantsPanel leagueId={id} reloadKey={reloadKey} onChanged={refresh} />
            </>
          )}{" "}
          {section === "Standings" && (
            <StandingsTable
              downloadable
              leagueId={id}
              viewerId={user?.id ?? null}
              reloadKey={reloadKey}
              scoring={{
                first: league.points_first,
                second: league.points_second,
                third: league.points_third,
                participation: league.points_participation,
              }}
            />
          )}{" "}
          {games && (
            <>
              {" "}
              <QuizSchedule
                leagueId={id}
                items={leagueQuizzes}
                myQuizzes={myQuizzes}
                onChanged={() => void load()}
              />
              <MatchdayList
                matchdays={matchdays}
                emptyText={
                  effective === "active"
                    ? "No matchdays yet. Start the first one above."
                    : "No matchdays yet. Start the season to run one."
                }
              />
            </>
          )}{" "}
          {section === "Settings" && (
            <section
              aria-labelledby="danger-heading"
              className="pt-6 border-t border-border space-y-3"
            >
              <h2
                id="danger-heading"
                className="font-mono text-[10px] uppercase tracking-widest text-foreground/50"
              >
                League settings
              </h2>
              <div className="flex flex-wrap gap-3">
                <ConfirmAction
                  title={league.archived_at ? "Restore this league?" : "Archive this league?"}
                  body={
                    league.archived_at
                      ? "It shows up on the leagues page again and players can register if the season is open."
                      : "It disappears from the leagues page and no one can register or play new matchdays. Standings are kept."
                  }
                  confirmLabel={league.archived_at ? "Restore" : "Archive"}
                  onConfirm={() => void toggleArchive()}
                  className="min-h-11 border border-border px-4 font-mono text-xs uppercase text-foreground/70 hover:border-volt hover:text-volt"
                >
                  {league.archived_at ? "Restore league" : "Archive league"}
                </ConfirmAction>
                <ConfirmAction
                  title="Delete this league?"
                  body="Registrations, the league code and the quiz schedule are deleted. Game results stay on players' profiles."
                  confirmLabel="Delete league"
                  danger
                  onConfirm={() => void deleteLeague()}
                  className="min-h-11 border border-border px-4 font-mono text-xs uppercase text-pink-shock hover:border-pink-shock"
                >
                  Delete league
                </ConfirmAction>
              </div>
            </section>
          )}
        </div>
      </div>
    </HostShell>
  );
}

function EditLeagueForm({ league, onSaved }: { league: LeagueRow; onSaved: () => void }) {
  const [name, setName] = useState(league.name);
  const [description, setDescription] = useState(league.description ?? "");
  const [startDate, setStartDate] = useState(league.start_date ?? "");
  const [endDate, setEndDate] = useState(league.end_date ?? "");
  const [visibility, setVisibility] = useState<LeagueVisibility>(league.visibility);
  const [coverUrl, setCoverUrl] = useState(league.cover_image_url ?? "");
  const [points, setPoints] = useState({
    first: league.points_first,
    second: league.points_second,
    third: league.points_third,
    participation: league.points_participation,
  });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Give the league a name");
    if (startDate && endDate && endDate < startDate)
      return toast.error("The end date must be after the start date");
    setBusy(true);
    const clamp = (n: number) =>
      Math.max(0, Math.min(1000, Math.round(Number.isFinite(n) ? n : 0)));
    const { error } = await supabase
      .from("leagues")
      .update({
        name: name.trim(),
        description: description.trim() || null,
        start_date: startDate || null,
        end_date: endDate || null,
        visibility,
        cover_image_url: coverUrl.trim() || null,
        points_first: clamp(points.first),
        points_second: clamp(points.second),
        points_third: clamp(points.third),
        points_participation: clamp(points.participation),
      } as never)
      .eq("id", league.id);
    setBusy(false);
    if (error) return toastError(error, { context: "save league" });
    toast.success("League updated", {
      description: "Standings use the new point values right away.",
    });
    onSaved();
  }

  const input =
    "w-full bg-background border border-border px-3 py-2.5 font-mono text-xs focus:outline-none focus:border-volt";
  const label = "flex flex-col gap-1";
  const caption = "font-mono text-[10px] uppercase text-foreground/60";

  return (
    <form onSubmit={save} className="bg-card border border-border p-5 grid gap-4 sm:grid-cols-2">
      <label className={`${label} sm:col-span-2`}>
        <span className={caption}>Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={80}
          className={input}
        />
      </label>
      <label className={`${label} sm:col-span-2`}>
        <span className={caption}>Description</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className={input}
        />
      </label>
      <label className={label}>
        <span className={caption}>Start date</span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className={input}
        />
      </label>
      <label className={label}>
        <span className={caption}>End date (season closes after this day)</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className={input}
        />
      </label>
      <label className={label}>
        <span className={caption}>Who can find it</span>
        <select
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as LeagueVisibility)}
          className={input}
        >
          <option value="public">Public · listed, anyone can register</option>
          <option value="private">Private · league code required</option>
        </select>
      </label>
      <label className={label}>
        <span className={caption}>Cover image URL</span>
        <input
          value={coverUrl}
          onChange={(e) => setCoverUrl(e.target.value)}
          placeholder="https://…"
          className={input}
        />
      </label>
      <fieldset className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <legend className={`${caption} mb-2`}>
          Points per game (changes apply to the whole season)
        </legend>
        {(
          [
            ["first", "1st"],
            ["second", "2nd"],
            ["third", "3rd"],
            ["participation", "Others"],
          ] as const
        ).map(([key, text]) => (
          <label key={key} className={label}>
            <span className={caption}>{text}</span>
            <input
              type="number"
              min={0}
              max={1000}
              value={points[key]}
              onChange={(e) => setPoints((p) => ({ ...p, [key]: Number(e.target.value) }))}
              className={input}
            />
          </label>
        ))}
      </fieldset>
      <button
        disabled={busy}
        className="sm:col-span-2 min-h-12 bg-volt text-background font-display text-lg uppercase italic skew-cta disabled:opacity-50"
      >
        {busy ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
