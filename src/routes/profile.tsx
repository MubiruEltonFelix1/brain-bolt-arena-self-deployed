import { PlayerPassport } from "@/components/PlayerPassport";
import type { PassportRun } from "@/lib/passport";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { HostShell } from "@/components/host-shell";
import { CrewPicker } from "@/components/lobby/CrewPicker";
import { ArenaCrew } from "@/components/arena/ArenaCrew";
import { PlayerProgress } from "@/components/PlayerProgress";
import { parseCrew, loadCrew, rememberCrew } from "@/lib/crew";
import { rankedPlace, runXP } from "@/lib/progression";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { DEFAULT_AVATAR_ID } from "@/lib/avatar";
import {
  computeStats,
  personalBest,
  ordinal,
  isSoloRun,
  placementLabel,
  type PlayerStats,
} from "@/lib/player-stats";
import { toast } from "sonner";
import { toastError } from "@/lib/errors";
import { MyLeagueRow } from "@/components/league/my-league-row";
import { PageLoader } from "@/components/BoltLoader";
import { getMyLeagues, type MyLeague } from "@/lib/leagues/api";

/** Field-level validation copy that must surface verbatim (not masked by the generic layer). */
function validationError(message: string): Error {
  const err = new Error(message);
  err.name = "ValidationError";
  return err;
}

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
  head: () => ({
    meta: [
      { title: "Player Profile · BrainBolt" },
      { name: "description", content: "Your BrainBolt player identity: avatar, competition stats, personal best and recent matches." },
      { property: "og:title", content: "Player Profile · BrainBolt" },
      { property: "og:description", content: "Your BrainBolt player identity: avatar, competition stats, personal best and recent matches." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Profile = {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  avatar_id: string | null;
  created_at: string;
  username_updated_at: string | null;
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function ProfilePage() {
  const gate = useAuthGate({ reason: "sign-in" });
  const { user } = gate;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarId, setAvatarId] = useState<string>(DEFAULT_AVATAR_ID);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const [history, setHistory] = useState<PassportRun[]>([]);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [myLeagues, setMyLeagues] = useState<MyLeague[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const data = await getMyLeagues().catch(() => [] as MyLeague[]);
      if (!cancelled) setMyLeagues(data);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setProfileError(false);
      setEditing(false);
      setLoading(true);
      let { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw error;
      if (!data) {
        const fallback =
          (user.user_metadata?.display_name as string) ||
          (user.user_metadata?.full_name as string) ||
          (user.user_metadata?.name as string) ||
          user.email?.split("@")[0] ||
          "Player";
        const ins = await supabase
          .from("profiles")
          .insert({ id: user.id, display_name: fallback, avatar_id: loadCrew() })
          .select("*")
          .single();
        data = ins.data;
      }
      if (cancelled) return;
      if (!data) throw new Error("Profile unavailable");
      const p = data as Profile;
      setProfile(p);
      setDisplayName(p.display_name ?? "");
      setUsername(p.username ?? "");
      setAvatarId(p.avatar_id ?? loadCrew());
      setLoading(false);
    })().catch(() => { if (!cancelled) setProfileError(true); });
    return () => { cancelled = true; };
  }, [user?.id, attempt]);

  // Competition history + derived stats (no new tables)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setStatsLoading(true);
      setHistoryError(false);
      setStats(null);
      setHistory([]);
      // Page by completion time with a stable tie-breaker. Never let old results
      // silently drop off a player's progress when they finish their 201st game.
      const results = new Map<string, PassportRun>();
      for (let offset = 0; !cancelled; offset += 200) {
        const { data, error } = await supabase.from("competition_results")
          .select("id,session_id,quiz_id,final_score,final_rank,total_participants,accuracy_percentage,completed_at,quizzes(title,arena_category)")
          .eq("profile_id", user.id)
          .order("completed_at", { ascending: false }).order("id", { ascending: false })
          .range(offset, offset + 199);
        if (error) throw error;
        for (const r of data ?? []) {
          results.set(r.id, {
            id: r.id, quiz_id: r.quiz_id, session_id: r.session_id ?? "",
            final_rank: Number(r.final_rank), final_score: Number(r.final_score),
            total_participants: Number(r.total_participants),
            accuracy_percentage: Number(r.accuracy_percentage ?? 0),
            completed_at: r.completed_at,
            category: (r.quizzes as unknown as { arena_category?: string } | null)?.arena_category,
            quiz_title: (r.quizzes as { title?: string } | null)?.title ?? "Untitled quiz",
          });
        }
        if (!data || data.length < 200) break;
      }
      const rows = Array.from(results.values());
      // Limit URL length when counting a long history of hosted matches.
      let answered = 0, correct = 0;
      for (let offset = 0; !cancelled; offset += 60) {
        const { data: parts, error } = await supabase.from("participants")
          .select("id").eq("profile_id", user.id).order("id").range(offset, offset + 59);
        if (error) throw error;
        if (!parts?.length) break;
        const ids = parts.map(p => p.id);
        const [total, ok] = await Promise.all([
          supabase.from("answers").select("id", { count: "exact", head: true }).in("participant_id", ids),
          supabase.from("answers").select("id", { count: "exact", head: true }).in("participant_id", ids).eq("is_correct", true),
        ]);
        if (total.error || ok.error) throw total.error ?? ok.error;
        answered += total.count ?? 0;
        correct += ok.count ?? 0;
        if (parts.length < 60) break;
      }

      if (cancelled) return;
      setHistory(rows);
      setStats(computeStats(rows, { answered, correct }));
      setStatsLoading(false);
    })().catch(() => {
      if (!cancelled) { setHistoryError(true); setStatsLoading(false); }
    });
    return () => { cancelled = true; };
  }, [user?.id, attempt]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !user) return;
    setSaving(true);
    try {
      const patch: { display_name?: string; username?: string | null; username_updated_at?: string; avatar_id?: string } = {};
      if (displayName.trim() && displayName !== profile.display_name) {
        patch.display_name = displayName.trim();
      }
      if (avatarId && avatarId !== profile.avatar_id) {
        patch.avatar_id = avatarId;
      }
      const nextUsername = username.trim() || null;
      if (nextUsername !== profile.username) {
        if (nextUsername) {
          if (!/^[a-zA-Z0-9_]{3,20}$/.test(nextUsername)) {
            throw validationError("Username: 3–20 chars, letters/numbers/underscore only.");
          }
          const { data: taken } = await supabase
            .from("profiles")
            .select("id")
            .ilike("username", nextUsername)
            .neq("id", user.id)
            .maybeSingle();
          if (taken) throw validationError("Username already taken.");
        }
        patch.username = nextUsername;
        patch.username_updated_at = new Date().toISOString();
      }
      if (Object.keys(patch).length === 0) {
        toast.info("Nothing to save");
        return;
      }
      const { data, error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", user.id)
        .select("*")
        .single();
      if (error) throw error;
      setProfile(data as Profile);
      if (parseCrew(avatarId)) rememberCrew(avatarId);
      try { sessionStorage.removeItem("arena-look:" + user.id); } catch { /* optional */ }
      toast.success("Profile updated");
      setEditing(false);
    } catch (err) {
      if (err instanceof Error && err.name === "ValidationError") {
        toast.error(err.message);
      } else {
        toastError(err, { context: "update profile", fallback: "Could not update your profile." });
      }
    } finally {
      setSaving(false);
    }
  }

  // A session we could not verify is not a signed-out session. Offer a retry
  // rather than bouncing the user to the sign-in page on a dropped connection.
  if (gate.error) {
    return (
      <HostShell title="Profile">
        <div className="grid min-h-[60vh] place-items-center px-6">
          <div className="max-w-md space-y-4 text-center">
            <p className="font-display text-2xl italic uppercase">Can&apos;t confirm your session</p>
            <p className="text-sm text-foreground/60">{gate.error}</p>
            <button
              onClick={() => void gate.retry()}
              className="min-h-11 bg-volt text-background font-display text-lg uppercase italic px-6 py-3 skew-cta"
            >
              TRY AGAIN
            </button>
          </div>
        </div>
      </HostShell>
    );
  }

  if (profileError) return (
    <HostShell title="Profile"><div className="p-8 text-center">
      <p role="alert">Couldn’t load your profile.</p>
      <button className="min-h-11 text-volt" onClick={() => setAttempt(n => n + 1)}>Try again</button>
    </div></HostShell>
  );
  if (gate.pending || loading || !profile || profile.id !== user?.id) {
    return (
      <HostShell title="Profile">
        <PageLoader fill="section" label="Loading your profile" />
      </HostShell>
    );
  }

  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
  });
  const best = personalBest(history);

  return (
    <HostShell title="Profile">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 space-y-7">
        <PlayerPassport key={profile.id} owner={profile.id} name={profile.display_name} avatar={avatarId} editing={editing} rows={statsLoading || historyError ? null : history}>
        <header className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
          {parseCrew(avatarId) ? <ArenaCrew id={avatarId} size={144} cheer={editing} /> :
            <PlayerAvatar avatarId={avatarId} seed={profile.id} size={96} />}
          <div className="min-w-0 max-w-full flex-1">
            <h1 className="font-display text-4xl italic uppercase tracking-tighter truncate">
              {profile.display_name}
            </h1>
            <div className="font-mono text-xs uppercase text-volt truncate">
              {profile.username ? `@${profile.username}` : "no username set"}
            </div>
            <div className="font-mono text-[10px] uppercase text-foreground/40 mt-1">
              Member since {joined}
            </div>
          </div>
          <button
            disabled={saving}
            onClick={() => {
              if (editing) {
                setAvatarId(profile.avatar_id ?? loadCrew());
                setDisplayName(profile.display_name);
                setUsername(profile.username ?? "");
              }
              setEditing(!editing);
            }}
            className="min-h-11 bg-volt text-black rounded-xl px-4 font-bold"
          >
            {editing ? "Cancel" : "Edit player"}
          </button>
        </header>
        </PlayerPassport>

        {/* Edit panel */}
        {editing && (
          <section className="border border-border bg-card p-6 space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">
                Your Brain Bolt champion
              </p>
              <CrewPicker value={avatarId} onChange={setAvatarId} />
              <p className="text-sm text-foreground/70">Save an Island character to use it by default in Arena and live lobbies.</p>
            </div>

            <form onSubmit={save} className="space-y-4">
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">Display name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  required
                  className="mt-1 w-full bg-background border border-border py-3 px-4 font-mono text-sm focus:outline-none focus:border-volt"
                />
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">Username</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ""))}
                  placeholder="letters, numbers, underscore"
                  className="mt-1 w-full bg-background border border-border py-3 px-4 font-mono text-sm focus:outline-none focus:border-volt"
                />
                <span className="block mt-1 font-mono text-[10px] uppercase text-foreground/40">
                  3–20 characters. Must be unique.
                </span>
              </label>

              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">Email</span>
                <input
                  value={user?.email ?? ""}
                  disabled
                  className="mt-1 w-full bg-background/50 border border-border py-3 px-4 font-mono text-sm text-foreground/50"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="bg-volt text-background font-display text-xl px-8 py-3 skew-cta active:scale-95 transition-transform disabled:opacity-60"
              >
                {saving ? "SAVING..." : "SAVE"}
              </button>
            </form>
          </section>
        )}

        {historyError ? <div role="alert" className="rounded-xl bg-card p-5">
          Progress is unavailable. <button className="min-h-11 text-volt" onClick={() => setAttempt(n => n + 1)}>Retry</button>
        </div> : !statsLoading && <PlayerProgress rows={history} />}
        {/* Stats */}
        <section className="space-y-3">
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">Player statistics</h2>
          {historyError ? null : statsLoading || !stats ? (
            <div className="border border-border bg-card p-6 font-mono text-xs uppercase text-foreground/40">Crunching numbers...</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Games played" value={stats.played} />
              <Stat label="Multiplayer wins" value={stats.won} />
              <Stat label="Multiplayer podiums" value={stats.podiums} />
              <Stat label="Avg accuracy" value={`${stats.avgAccuracy}%`} />
              <Stat label="Avg score" value={stats.avgScore.toLocaleString()} />
              <Stat label="Best score" value={stats.bestScore.toLocaleString()} />
              <Stat label="Hosted answers" value={stats.questionsAnswered.toLocaleString()} />
              <Stat label="Correct hosted answers" value={stats.correctAnswers.toLocaleString()} />
            </div>
          )}
        </section>

        {/* Personal best */}
        {best && (
          <section className="space-y-3">
            <h2 className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">Personal best</h2>
            <div className="border-2 border-volt bg-card p-6 flex flex-wrap items-center gap-6">
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl italic uppercase truncate">{best.quiz_title}</div>
                <div className="font-mono text-[10px] uppercase text-foreground/40 mt-1">
                  {fmtDate(best.completed_at)} ·{" "}
                  {isSoloRun(best)
                    ? "Solo run"
                    : `${ordinal(best.final_rank)} of ${best.total_participants}`}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-4xl text-volt leading-none">{best.final_score.toLocaleString()}</div>
                <div className="font-mono text-[10px] uppercase text-foreground/40 mt-1">
                  {Number(best.accuracy_percentage)}% accuracy
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Leagues: the ones this player is registered in, with official positions. */}
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">Leagues</h2>
            <Link to="/leagues" className="font-mono text-[10px] uppercase tracking-widest text-volt hover:underline">
              {myLeagues.length > 0 ? "All leagues →" : "Find a league →"}
            </Link>
          </div>
          {myLeagues.length > 0 ? (
            <ul className="divide-y divide-border border border-border bg-card">
              {myLeagues.map((l) => (
                <li key={l.league_id}>
                  <MyLeagueRow league={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="border border-dashed border-border p-5 text-sm text-foreground/50">
              Register for a league to play a season and climb its table.
            </p>
          )}
        </section>

        {/* Recent competitions */}
        <section className="space-y-3">
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-foreground/60">Recent competitions</h2>
          {statsLoading || historyError ? null : history.length === 0 ? (
            <div className="border-2 border-dashed border-border p-10 text-center space-y-3">
              <PlayerAvatar avatarId={avatarId} seed={profile.id} size={64} className="mx-auto" />
              <p className="font-display text-2xl italic uppercase text-foreground/70">No competitions yet</p>
              <p className="text-foreground/50 text-sm max-w-sm mx-auto">
                Your stats light up the moment you finish your first match. Warm up solo or jump into a hosted competition.
              </p>
              <div className="flex flex-wrap gap-3 justify-center pt-2">
                <Link to="/arena" className="bg-volt text-background font-display text-lg px-6 py-3 skew-cta active:scale-95">
                  PLAY ARENA
                </Link>
                <Link to="/training" className="border border-border px-6 py-3 font-mono text-xs uppercase hover:border-volt hover:text-volt transition-colors">
                  Training arena
                </Link>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border border border-border bg-card">
              {history.slice(0, 10).map((r) => (
                <li key={r.id} className="flex items-center gap-4 p-4">
                  <PlayerAvatar avatarId={avatarId} seed={profile.id} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-lg italic uppercase truncate">{r.quiz_title}</div>
                    <div className="font-mono text-[10px] uppercase text-foreground/40">
                      {fmtDate(r.completed_at)} · {Number(r.accuracy_percentage)}% accuracy
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={
                        "font-display text-xl " +
                        (!isSoloRun(r) && r.final_rank <= 3 ? "text-volt" : "")
                      }
                    >
                      {placementLabel(r)}
                    </div>
                    <div className="font-mono text-[10px] uppercase text-foreground/40">
                      {r.final_score.toLocaleString()} pts · +{runXP(r.accuracy_percentage, rankedPlace(r))} XP
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>


      </div>
    </HostShell>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border border-border bg-card p-4">
      <div className="font-display text-3xl leading-none">{value}</div>
      <div className="font-mono text-[10px] uppercase tracking-widest text-foreground/40 mt-2">{label}</div>
    </div>
  );
}
