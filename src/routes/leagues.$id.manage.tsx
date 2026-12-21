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
  const navigate = useNavigate();
  const [league, setLeague] = useState<LeagueRow | null>(null);
  const [info, setInfo] = useState<LeaguePublic | null>(null);
  const [matchdays, setMatchdays] = useState<LeagueMatchday[]>([]);
  const [leagueQuizzes, setLeagueQuizzes] = useState<LeagueQuiz[]>([]);
  const [myQuizzes, setMyQuizzes] = useState<Quiz[]>([]);
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    const { data: l, error } = await supabase
      .from("leagues")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) return toastError(error, { context: "load league" });
    // Only the owner manages; everyone else sees the public page.
    if (!l || (user && (l as LeagueRow).owner_principal_id !== user.id)) {
      void navigate({ to: "/leagues/$id", params: { id }, replace: true });
      return;
    }
    setLeague(l as LeagueRow);
    const [pub, md, { data: lq }] = await Promise.all([
      getLeaguePublic(id).catch(() => null),
      getLeagueMatchdays(id).catch(() => [] as LeagueMatchday[]),
      supabase
        .from("league_quizzes")
        .select("id,quiz_id,position,quiz:quizzes(id,title,archived_at)")
        .eq("league_id", id)
        .order("position"),
    ]);
    setInfo(pub);
    setMatchdays(md);
    setLeagueQuizzes((lq as unknown as LeagueQuiz[] | null) ?? []);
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
    void navigate({ to: "/leagues" });
  }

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
      <div className="max-w-3xl mx-auto px-5 py-8 space-y-8">
        <Link
          to="/leagues/$id"
          params={{ id }}
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase text-foreground/60 hover:text-volt"
        >
          ← View league page
        </Link>

        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
              {league.archived_at ? "Archived" : LEAGUE_STAGE_LABEL[effective]} ·{" "}
              {league.visibility === "private" ? "Private" : "Public"} ·{" "}
              {info?.registered_count ?? 0} registered
            </p>
            <h1 className="font-display text-5xl italic uppercase leading-[0.95] break-words">
              {league.name}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            aria-expanded={editing}
            className="min-h-11 border border-border px-4 font-mono text-xs uppercase hover:border-volt hover:text-volt"
          >
            {editing ? "Close editor" : "Edit details"}
          </button>
        </header>

        {editing && (
          <EditLeagueForm
            league={league}
            onSaved={() => {
              setEditing(false);
              refresh();
            }}
          />
        )}

        {expiredByDate && (
          <div
            role="status"
            className="border border-amber-spark/40 bg-amber-spark/10 px-4 py-3 text-sm text-foreground/80"
          >
            The season ended on {league.end_date}. Extend the end date in Edit details to reopen it.
          </div>
        )}

        <SeasonCard league={league} effective={effective} onChanged={refresh} />

        {!league.archived_at && effective === "active" && (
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

        <LeagueCodeCard leagueId={id} visibility={league.visibility} />

        <RegistrantsPanel leagueId={id} reloadKey={reloadKey} onChanged={refresh} />

        <StandingsTable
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

        <section aria-labelledby="danger-heading" className="pt-6 border-t border-border space-y-3">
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
