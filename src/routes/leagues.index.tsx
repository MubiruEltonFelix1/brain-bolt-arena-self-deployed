import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PublicShell } from "@/components/public-shell";
import { SkeletonList } from "@/components/EmptyState";
import { useAuthState } from "@/lib/auth-state";
import { useHostStatus } from "@/hooks/use-host-status";
import { logActionError, toastError, toastHostAccessError } from "@/lib/errors";
import {
  getMyLeagues,
  listPublicLeagues,
  type MyLeague,
  type PublicLeagueSummary,
} from "@/lib/leagues/api";
import { leagueCodePath } from "@/lib/leagues/code";
import { LEAGUE_STAGE_LABEL, LEAGUE_STATUS_LABEL, type LeagueStatus } from "@/lib/leagues/season";
import { MyLeagueRow } from "@/components/league/my-league-row";

export const Route = createFileRoute("/leagues/")({
  component: LeagueHub,
  head: () => ({
    meta: [
      { title: "Leagues · BrainBolt" },
      {
        name: "description",
        content: "Join a BrainBolt league, play every matchday and climb the season table.",
      },
      { property: "og:title", content: "Leagues · BrainBolt" },
      {
        property: "og:description",
        content: "Join a BrainBolt league, play every matchday and climb the season table.",
      },
    ],
  }),
});

function LeagueHub() {
  const { user, status } = useAuthState();
  const signedIn = status === "authenticated" && user != null;
  const [publicLeagues, setPublicLeagues] = useState<PublicLeagueSummary[] | null>(null);
  const [myLeagues, setMyLeagues] = useState<MyLeague[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (status === "loading") return;
    let cancelled = false;
    setFailed(false);
    listPublicLeagues()
      .then((r) => !cancelled && setPublicLeagues(r))
      .catch((e) => {
        logActionError(e, "list public leagues");
        if (!cancelled) setFailed(true);
      });
    if (signedIn) {
      getMyLeagues()
        .then((r) => !cancelled && setMyLeagues(r))
        .catch((e) => {
          logActionError(e, "load my leagues");
          if (!cancelled) setMyLeagues([]);
        });
    } else {
      setMyLeagues(null);
    }
    return () => {
      cancelled = true;
    };
  }, [status, signedIn, user?.id]);

  return (
    <PublicShell path="/leagues">
      <div className="max-w-2xl mx-auto px-5 py-10 space-y-10">
        <header className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-volt">Leagues</p>
          <h1 className="font-display text-5xl italic uppercase leading-[0.95]">Play a season</h1>
          <p className="text-foreground/70 text-sm max-w-md">
            Register once, play every matchday and climb the table. Your best finishes earn league
            points.
          </p>
        </header>

        <JoinWithCode />

        {signedIn && <MyLeagues leagues={myLeagues} />}

        <section aria-labelledby="public-heading" className="space-y-3">
          <h2 id="public-heading" className="font-display text-2xl italic uppercase">
            Public leagues
          </h2>
          {failed ? (
            <p className="border border-border bg-card p-5 text-sm text-foreground/60">
              We couldn't load leagues. Check your connection and refresh the page.
            </p>
          ) : publicLeagues === null ? (
            <SkeletonList rows={3} height="h-20" />
          ) : publicLeagues.length === 0 ? (
            <div className="border-2 border-dashed border-border p-8 text-center text-sm text-foreground/50">
              No public leagues right now. If your host gave you a code, enter it above.
            </div>
          ) : (
            <ul className="grid gap-3">
              {publicLeagues.map((l) => (
                <li key={l.id}>
                  <PublicLeagueCard league={l} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {signedIn && <LeaguesYouRun />}
      </div>
    </PublicShell>
  );
}

function JoinWithCode() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const path = leagueCodePath(code);
    if (!path) {
      setError("League codes look like LG-7KQ2-XMP4. Check the code with your host.");
      return;
    }
    setError(null);
    void navigate({ to: path as never });
  }

  return (
    <section
      aria-labelledby="code-heading"
      className="relative overflow-hidden border-2 border-volt bg-card p-5 space-y-3"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-volt/10 blur-3xl"
      />
      <div className="relative space-y-3">
        <h2 id="code-heading" className="font-display text-2xl italic uppercase">
          Join a private league
        </h2>
        <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2" noValidate>
          <label htmlFor="league-code" className="sr-only">
            League code
          </label>
          <input
            id="league-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            placeholder="LG-XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={16}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "league-code-error" : "league-code-help"}
            className="flex-1 min-h-14 bg-background border-2 border-border px-4 font-display text-2xl tracking-[0.12em] uppercase text-center sm:text-left focus:outline-none focus:border-volt"
          />
          <button
            type="submit"
            className="min-h-14 bg-volt text-background font-display text-xl uppercase italic px-6 skew-cta active:scale-95"
          >
            Find league
          </button>
        </form>
        {error ? (
          <p id="league-code-error" role="alert" className="text-sm text-pink-shock">
            {error}
          </p>
        ) : (
          <p id="league-code-help" className="text-xs text-foreground/60">
            Your host can share it from their league page.
          </p>
        )}
      </div>
    </section>
  );
}

function MyLeagues({ leagues }: { leagues: MyLeague[] | null }) {
  return (
    <section aria-labelledby="mine-heading" className="space-y-3">
      <h2 id="mine-heading" className="font-display text-2xl italic uppercase">
        My leagues
      </h2>
      {leagues === null ? (
        <SkeletonList rows={2} height="h-16" />
      ) : leagues.length === 0 ? (
        <div className="border-2 border-dashed border-border p-6 text-center text-sm text-foreground/50">
          You haven't joined a league yet. Pick a public one below or enter a code.
        </div>
      ) : (
        <ul className="bg-card border border-border divide-y divide-border">
          {leagues.map((l) => (
            <li key={l.league_id}>
              <MyLeagueRow league={l} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PublicLeagueCard({ league: l }: { league: PublicLeagueSummary }) {
  return (
    <Link
      to="/leagues/$id"
      params={{ id: l.id }}
      className="bg-card border border-border p-4 flex items-center gap-4 hover:border-volt transition-colors"
    >
      {l.cover_image_url ? (
        <img
          src={l.cover_image_url}
          alt=""
          className="size-14 shrink-0 object-cover border border-border"
        />
      ) : (
        <div
          aria-hidden="true"
          className="size-14 shrink-0 grid place-items-center bg-volt/10 border border-volt/30 skew-x-[-8deg]"
        >
          <span className="font-display text-2xl italic text-volt">
            {l.name.slice(0, 1).toUpperCase()}
          </span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl italic uppercase truncate">{l.name}</span>
          {l.is_live && (
            <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-pink-shock/60 text-pink-shock">
              ● Live now
            </span>
          )}
          {l.viewer_registration_status === "active" && (
            <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-volt/50 text-volt">
              Registered
            </span>
          )}
        </p>
        <p className="font-mono text-[10px] uppercase text-foreground/50 mt-0.5">
          {LEAGUE_STATUS_LABEL[l.effective_status]} · {l.registered_count} registered ·{" "}
          {l.matchdays_played} game
          {l.matchdays_played === 1 ? "" : "s"}
        </p>
      </div>
      <span aria-hidden="true" className="font-mono text-xs text-volt">
        →
      </span>
    </Link>
  );
}

type OwnedLeague = {
  id: string;
  name: string;
  status: LeagueStatus;
  visibility: "public" | "private";
  archived_at: string | null;
};

/** Host tools: the leagues you own and a short create form. Hidden for players. */
function LeaguesYouRun() {
  const navigate = useNavigate();
  const { user, canHost, loading } = useHostStatus();
  const [owned, setOwned] = useState<OwnedLeague[] | null>(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("leagues")
        .select("id,name,status,visibility,archived_at")
        .eq("owner_principal_id", user.id)
        .order("created_at", { ascending: false });
      if (error) logActionError(error, "load owned leagues");
      if (!cancelled) setOwned((data as OwnedLeague[] | null) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (loading || owned === null) return null;
  if (!canHost && owned.length === 0) return null;

  return (
    <section aria-labelledby="run-heading" className="space-y-3 pt-6 border-t border-border">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="run-heading" className="font-display text-2xl italic uppercase">
          Leagues you run
        </h2>
        {canHost && (
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            aria-expanded={showForm}
            className="min-h-11 border border-volt px-4 font-mono text-xs uppercase text-volt hover:bg-volt hover:text-background"
          >
            {showForm ? "Close" : "+ New league"}
          </button>
        )}
      </div>

      {showForm && (
        <CreateLeagueForm
          onCreated={(id) => void navigate({ to: "/leagues/$id/manage", params: { id } })}
          onHostAccess={() =>
            toastHostAccessError({
              context: "create league pre-check",
              requestHostAccess: () => void navigate({ to: "/request-hosting" }),
            })
          }
          canHost={canHost}
          userId={user!.id}
        />
      )}

      {owned.length === 0 ? (
        !showForm && (
          <div className="border-2 border-dashed border-border p-6 text-center text-sm text-foreground/50">
            Run a season, not just a night. Create a league, open registration and start matchdays
            from its page.
          </div>
        )
      ) : (
        <ul className="bg-card border border-border divide-y divide-border">
          {owned.map((l) => (
            <li key={l.id}>
              <Link
                to="/leagues/$id/manage"
                params={{ id: l.id }}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-background/40"
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">{l.name}</p>
                  <p className="font-mono text-[10px] uppercase text-foreground/50">
                    {l.archived_at ? "Archived" : LEAGUE_STAGE_LABEL[l.status]} · {l.visibility}
                  </p>
                </div>
                <span className="font-mono text-xs uppercase text-volt shrink-0">Manage →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CreateLeagueForm({
  userId,
  canHost,
  onCreated,
  onHostAccess,
}: {
  userId: string;
  canHost: boolean;
  onCreated: (id: string) => void;
  onHostAccess: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canHost) return onHostAccess();
    if (!name.trim()) return toast.error("Give the league a name");
    if (startDate && endDate && endDate < startDate)
      return toast.error("The end date must be after the start date");
    setBusy(true);
    const { data, error } = await supabase
      .from("leagues")
      .insert({
        owner_principal_id: userId,
        name: name.trim(),
        description: description.trim() || null,
        visibility,
        start_date: startDate || null,
        end_date: endDate || null,
      } as never)
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) return toastError(error, { context: "create league", onHostAccess });
    toast.success("League created", {
      description: "Open registration when you're ready to share it.",
    });
    onCreated((data as { id: string }).id);
  }

  const input =
    "w-full bg-background border border-border px-3 py-2.5 font-mono text-xs focus:outline-none focus:border-volt";
  const caption = "font-mono text-[10px] uppercase text-foreground/60";

  return (
    <form onSubmit={submit} className="bg-card border border-border p-5 grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={caption}>League name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={80}
          placeholder="Friday Night League"
          className={input}
          autoFocus
        />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={caption}>Description (optional)</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={caption}>Who can join</span>
        <select
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as "public" | "private")}
          className={input}
        >
          <option value="public">Public · listed here, anyone can register</option>
          <option value="private">Private · players need your league code</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className={caption}>Start date (optional)</span>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={caption}>End date (optional)</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className={input}
        />
      </label>
      <button
        disabled={busy}
        className="sm:col-span-2 min-h-12 bg-volt text-background font-display text-lg uppercase italic skew-cta disabled:opacity-50"
      >
        {busy ? "Creating…" : "Create league"}
      </button>
    </form>
  );
}
