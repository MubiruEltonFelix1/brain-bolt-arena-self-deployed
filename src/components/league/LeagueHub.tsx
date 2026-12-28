import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Search, ArrowUpRight, Users, CalendarDays, KeyRound } from "lucide-react";
import { cover } from "@/lib/arena-discovery";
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

const filters = ["All", "Live now", "Registration open", "In season", "Completed"] as const;
export function LeagueHub() {
  const { user, status } = useAuthState();
  const [search, setSearch] = useState("");
  const [filter, select] = useState<(typeof filters)[number]>("All");
  const publicList = useQuery({
    queryKey: ["arena", "league-hub", user?.id ?? "guest"],
    queryFn: listPublicLeagues,
    enabled: status !== "loading",
    refetchInterval: 30000,
  });
  const mine = useQuery({
    queryKey: ["arena", "my-leagues", user?.id],
    queryFn: getMyLeagues,
    enabled: !!user,
  });
  const all = publicList.data ?? [];
  const matches = all
    .filter(
      (l) =>
        [l.name, l.description].join(" ").toLowerCase().includes(search.trim().toLowerCase()) &&
        (filter === "All" ||
          (filter === "Live now"
            ? l.is_live
            : filter === "In season"
              ? l.effective_status === "active"
              : filter === "Completed"
                ? l.effective_status === "completed"
                : l.effective_status === "registration_open")),
    )
    .sort(
      (a, b) =>
        Number(b.is_live) - Number(a.is_live) ||
        Number(b.effective_status === "registration_open") -
          Number(a.effective_status === "registration_open"),
    );
  return (
    <div className="space-y-8">
      <div className="grid lg:grid-cols-[1.25fr_1fr] gap-4">
        <header className="relative isolate rounded-3xl overflow-hidden bg-[#101448] p-6 sm:p-9 flex flex-col justify-center min-h-48 sm:min-h-56">
          <img
            alt=""
            src="/arena/photos/football.webp"
            className="absolute inset-0 size-full object-cover -z-20"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#050d28] via-[#111451]/95 to-[#5732b8]/70" />
          <div
            aria-hidden
            className="absolute right-[5%] top-1/2 -translate-y-1/2 -rotate-12 size-24 sm:size-44 rounded-full bg-volt/10 ring-1 ring-volt/30 grid place-items-center text-volt max-sm:opacity-40 -z-10"
          >
            <Trophy strokeWidth={1.5} className="size-2/3 drop-shadow-lg" />
          </div>
          <p className="text-xs uppercase tracking-[.2em] text-volt font-bold">League seasons</p>
          <h2 className="font-display text-4xl sm:text-6xl italic uppercase mt-3 leading-none">
            Climb the
            <br />
            <span className="text-volt">table.</span>
          </h2>
          <p className="mt-4 text-sm sm:max-w-[60%] text-slate-200">
            Register once. Earn points each matchday and track your place in the standings.
          </p>
        </header>
        <JoinWithCode />
      </div>
      {user && mine.isError ? (
        <button className="text-volt" onClick={() => void mine.refetch()}>
          Couldn’t load your leagues. Retry
        </button>
      ) : (
        user && <MyLeagues leagues={mine.data ?? null} />
      )}
      <section aria-labelledby="public-heading" className="space-y-4">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <h2 id="public-heading" className="font-bold text-2xl">
            Public leagues
          </h2>
          <label className="rounded-xl flex items-center gap-2 px-4 bg-card border border-white/10 w-full sm:w-72 focus-within:border-volt">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search leagues"
              placeholder="Search leagues"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-w-0 w-full bg-transparent outline-none min-h-11"
            />
          </label>
        </div>
        <div className="flex gap-2 flex-wrap">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => select(f)}
              aria-pressed={filter === f}
              className="rounded-full min-h-11 px-4 bg-white/5 text-sm font-semibold aria-pressed:bg-volt aria-pressed:text-black"
            >
              {f}
            </button>
          ))}
        </div>
        {publicList.isError ? (
          <button className="text-volt" onClick={() => void publicList.refetch()}>
            Couldn’t load public leagues. Retry
          </button>
        ) : !publicList.data ? (
          <SkeletonList rows={2} height="h-24" />
        ) : matches.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {matches.map((l) => (
              <li key={l.id} className="min-w-0">
                <PublicLeagueCard league={l} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl bg-card p-7 text-center space-y-3">
            <Trophy className="mx-auto text-cyan-300" />
            <p role="status">
              {!all.length
                ? "No public leagues yet. Join with an invitation code above."
                : filter === "Live now" && !search
                  ? "No matches are live right now."
                  : "No leagues match these filters."}
            </p>
            {all.length > 0 && (
              <button
                onClick={() => {
                  setSearch("");
                  select("All");
                }}
                className="text-volt min-h-11 font-semibold"
              >
                Show all leagues
              </button>
            )}
          </div>
        )}
      </section>
      {user && <LeaguesYouRun key={user.id} />}
    </div>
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
      className="relative min-w-0 overflow-hidden rounded-3xl border border-white/10 bg-[#0c1e30] p-5 sm:p-7 flex items-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-volt/10 blur-3xl"
      />
      <div className="relative w-full space-y-3">
        <h2 id="code-heading" className="font-display text-2xl italic uppercase">
          <KeyRound className="inline mr-2 text-volt" /> Join by code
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
            className="min-w-0 w-full flex-1 min-h-12 rounded-xl bg-background border border-white/20 px-3 font-display text-xl tracking-[0.12em] uppercase text-center sm:text-left focus:outline-none focus:border-volt"
          />
          <button
            type="submit"
            className="min-h-12 rounded-xl bg-volt text-black font-bold px-4 active:scale-95"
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
            Use the league code from your host. Game PINs go in Live Games.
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
        <div className="rounded-2xl bg-card p-6 text-center text-sm text-foreground/50">
          You haven't joined a league yet. Browse public leagues or enter a code above.
        </div>
      ) : (
        <ul className="rounded-2xl overflow-hidden bg-card border border-border divide-y divide-border">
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
  const fallback = cover("league-" + l.id, l.name);
  return (
    <Link
      to="/leagues/$id"
      params={{ id: l.id }}
      className="group flex flex-col h-full rounded-2xl bg-card border border-white/10 hover:border-volt overflow-hidden"
    >
      <div className="relative aspect-[2.5] overflow-hidden">
        <img
          src={l.cover_image_url || fallback}
          onError={(e) => {
            if (e.currentTarget.getAttribute("src") !== fallback) e.currentTarget.src = fallback;
          }}
          alt=""
          loading="lazy"
          className="size-full object-cover motion-safe:group-hover:scale-105 transition-transform"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/75 to-transparent" />
        <div className="absolute inset-x-3 bottom-3 flex gap-1 flex-wrap text-xs font-bold">
          <span
            className={
              "rounded-full px-3 py-1 " +
              (l.is_live ? "bg-rose-600 text-white" : "bg-black/85 text-cyan-200")
            }
          >
            {l.is_live
              ? "Live now"
              : l.effective_status === "active"
                ? "In season"
                : LEAGUE_STATUS_LABEL[l.effective_status]}
          </span>
          {l.viewer_registration_status === "active" && (
            <span className="rounded-full bg-volt text-black px-3 py-1">Registered</span>
          )}
        </div>
      </div>
      <div className="p-4 space-y-2 flex-1">
        <h3 className="text-xl font-bold break-words group-hover:text-volt">{l.name}</h3>
        {l.description && (
          <p className="line-clamp-2 text-sm text-foreground/70 break-words">{l.description}</p>
        )}
        {(l.start_date || l.end_date) && (
          <p className="text-xs text-slate-300">
            {l.start_date || "Until"} {l.start_date && l.end_date ? " – " : ""}
            {l.end_date}
          </p>
        )}
      </div>
      <div className="border-t border-white/10 flex gap-3 flex-wrap items-center p-4 text-sm">
        <span className="flex gap-1 items-center">
          <Users size={15} />
          {l.registered_count} registered
        </span>
        <span className="flex gap-1 items-center">
          <CalendarDays size={15} />
          {l.matchdays_played} played
        </span>
        <ArrowUpRight className="text-volt ml-auto" size={18} />
      </div>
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
  const ownerId = user?.id;
  const [owned, setOwned] = useState<OwnedLeague[] | null>(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!ownerId) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("leagues")
        .select("id,name,status,visibility,archived_at")
        .eq("owner_principal_id", ownerId)
        .order("created_at", { ascending: false });
      if (error) logActionError(error, "load owned leagues");
      if (!cancelled) setOwned((data as OwnedLeague[] | null) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [ownerId]);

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
            className="min-h-11 rounded-xl bg-volt px-4 font-bold text-black"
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
          <div className="rounded-2xl bg-card p-6 text-center text-sm text-foreground/50">
            Create a league, open registration and start matchdays from its page.
          </div>
        )
      ) : (
        <ul className="rounded-2xl overflow-hidden bg-card border border-border divide-y divide-border">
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
    "w-full min-w-0 rounded-xl bg-background border border-border px-3 py-3 text-base focus:outline-none focus:border-volt";
  const caption = "font-mono text-[10px] uppercase text-foreground/60";

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl bg-card border border-border p-5 grid gap-4 sm:grid-cols-2"
    >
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
        className="sm:col-span-2 min-h-12 rounded-xl bg-volt text-black font-bold disabled:opacity-50"
      >
        {busy ? "Creating…" : "Create league"}
      </button>
    </form>
  );
}
