import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LeagueShell } from "@/components/arena/ArenaTabs";
import { EmptyState, SkeletonList } from "@/components/EmptyState";
import { StandingsTable } from "@/components/league/standings-table";
import { LeaguePodium } from "@/components/league/league-podium";
import { ConfirmAction } from "@/components/league/confirm-action";
import { MatchdayList } from "@/components/league/matchday-list";
import { useAuthState } from "@/lib/auth-state";
import { authSearch, rememberReturnIntent } from "@/lib/return-intent";
import {
  getLeagueMatchdays,
  getLeaguePublic,
  getLeagueTable,
  registerForLeague,
  withdrawFromLeague,
  type LeagueMatchday,
  type LeaguePublic,
  type LeagueTableRow,
} from "@/lib/leagues/api";
import { registrationAction } from "@/lib/leagues/registration";
import { LEAGUE_STATUS_LABEL, seasonDateLabel } from "@/lib/leagues/season";
import { toastLeagueError } from "@/lib/leagues/errors";
import { logActionError } from "@/lib/errors";

export const Route = createFileRoute("/leagues/$id/")({
  component: LeaguePage,
  head: () => ({
    meta: [
      { title: "League · BrainBolt" },
      {
        name: "description",
        content: "Live standings, matchdays and registration for a BrainBolt league.",
      },
      { property: "og:title", content: "League · BrainBolt" },
      {
        property: "og:description",
        content: "Live standings, matchdays and registration for a BrainBolt league.",
      },
    ],
  }),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFRESH_MS = 30_000;

type LoadState = "loading" | "ready" | "missing" | "error";

function LeaguePage() {
  const { id } = Route.useParams();
  const { user, status: authStatus } = useAuthState();
  const signedIn = authStatus === "authenticated" && user != null;
  const [league, setLeague] = useState<LeaguePublic | null>(null);
  const [matchdays, setMatchdays] = useState<LeagueMatchday[]>([]);
  const [podium, setPodium] = useState<LeagueTableRow[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const playedRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!UUID_RE.test(id)) {
      setState("missing");
      return;
    }
    try {
      const [l, md] = await Promise.all([getLeaguePublic(id), getLeagueMatchdays(id)]);
      if (!l) {
        setState("missing");
        return;
      }
      // Refresh the standings only when a game finished since the last load.
      if (playedRef.current !== null && playedRef.current !== l.matchdays_played) {
        setReloadKey((k) => k + 1);
      }
      playedRef.current = l.matchdays_played;
      setLeague(l);
      setMatchdays(md);
      setState("ready");
      if (l.effective_status === "completed") {
        setPodium(await getLeagueTable(id, true));
      }
    } catch (e) {
      logActionError(e, "load league page");
      setState((s) => (s === "ready" ? s : "error"));
    }
  }, [id]);

  // Re-run when the viewer changes: their registration and access depend on it.
  useEffect(() => {
    if (authStatus === "loading") return;
    void load();
  }, [load, authStatus, user?.id]);

  // Light polling keeps the live-game button and table fresh for every
  // viewer, including signed-out ones who cannot receive private row events.
  useEffect(() => {
    if (state !== "ready") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [state, load]);

  // A different league is a fresh page.
  useEffect(() => {
    playedRef.current = null;
    setLeague(null);
    setPodium([]);
    setState("loading");
  }, [id]);

  const navigate = useNavigate();

  function signIn() {
    const path = `/leagues/${id}`;
    rememberReturnIntent({ path, reason: "sign-in" });
    void navigate({ to: "/auth", search: authSearch(path, "sign-in") });
  }

  async function register() {
    setBusy(true);
    try {
      await registerForLeague(id);
      toast.success("You're registered", { description: "Your games in this league now count." });
      setReloadKey((k) => k + 1);
      await load();
    } catch (e) {
      toastLeagueError(e, { context: "register for league", retry: register });
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    try {
      await withdrawFromLeague(id);
      toast.success("You've left the league");
      setReloadKey((k) => k + 1);
      await load();
    } catch (e) {
      toastLeagueError(e, { context: "withdraw from league" });
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") {
    return (
      <LeagueShell path={`/leagues/${id}`}>
        <div className="max-w-2xl mx-auto px-5 py-10">
          <SkeletonList rows={3} height="h-28" />
        </div>
      </LeagueShell>
    );
  }

  if (state === "missing" || state === "error" || !league) {
    return (
      <LeagueShell path={`/leagues/${id}`}>
        <div className="max-w-2xl mx-auto px-5 py-12">
          {state === "error" ? (
            <EmptyState
              eyebrow="Connection"
              title="Can't load this league"
              body="Check your connection and try again. Nothing has been lost."
            >
              <button
                type="button"
                onClick={() => {
                  setState("loading");
                  void load();
                }}
                className="bg-volt text-background font-display text-lg px-6 py-3 skew-cta"
              >
                TRY AGAIN
              </button>
            </EmptyState>
          ) : (
            <EmptyState
              eyebrow="Leagues"
              title="League not found"
              body="It may be private or no longer running. If your host gave you a league code, enter it on the leagues page."
            >
              <Link
                to="/arena"
                search={{ tab: "leagues" }}
                className="bg-volt text-background font-display text-lg px-6 py-3 skew-cta"
              >
                GO TO LEAGUES
              </Link>
            </EmptyState>
          )}
        </div>
      </LeagueShell>
    );
  }

  const status = league.effective_status;
  const seasonOver = status === "completed";
  const action = registrationAction({
    signedIn,
    isOwner: league.is_owner,
    status: league.viewer_registration_status,
    registrationOpen: league.registration_open,
    requiresCode: league.requires_code,
  });
  const dateLabel = seasonDateLabel(league.end_date, status);
  const primary =
    "inline-flex w-full min-h-14 items-center justify-center bg-volt text-background font-display text-xl uppercase italic px-6 py-3 skew-cta active:scale-95 transition-transform disabled:opacity-50";
  // Used when "Join live game" is already the primary action.
  const secondary =
    "inline-flex w-full min-h-12 items-center justify-center border-2 border-volt text-volt font-display text-lg uppercase italic px-6 py-2 hover:bg-volt hover:text-background transition-colors disabled:opacity-50";
  const quiet =
    "min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/50 hover:text-pink-shock disabled:opacity-50";

  return (
    <LeagueShell path={`/leagues/${id}`}>
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <Link
          to="/arena"
          search={{ tab: "leagues" }}
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase text-foreground/60 hover:text-volt"
        >
          ← Leagues
        </Link>

        {league.cover_image_url && (
          <img
            src={league.cover_image_url}
            alt=""
            className="w-full max-h-60 rounded-3xl object-cover"
          />
        )}

        <header className="rounded-3xl p-6 sm:p-8 bg-linear-to-br from-indigo-950 to-[#082a38] space-y-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
            {LEAGUE_STATUS_LABEL[status]} · {league.visibility === "private" ? "Private" : "Public"}
            {dateLabel && ` · ${dateLabel}`}
          </p>
          <h1 className="font-display text-5xl italic uppercase leading-[0.95] break-words">
            {league.name}
          </h1>
          {league.description && (
            <p className="text-foreground/70 text-sm max-w-xl">{league.description}</p>
          )}
          <p className="font-mono text-[10px] uppercase text-foreground/50">
            {league.registered_count} registered · {league.matchdays_played} game
            {league.matchdays_played === 1 ? "" : "s"} played
          </p>
        </header>

        <section
          aria-label="Your place in this league"
          aria-live="polite"
          className="rounded-2xl bg-card border border-border p-5 space-y-3"
        >
          {league.live_pin && action !== "owner" && (
            <>
              <p className="font-mono text-[10px] uppercase tracking-widest text-pink-shock">
                ● Matchday lobby is open
              </p>
              <Link to="/join/$code" params={{ code: league.live_pin }} className={primary}>
                Join lobby · PIN {league.live_pin}
              </Link>
            </>
          )}

          {action === "owner" && (
            <>
              <p className="text-sm text-foreground/70">
                {league.live_pin
                  ? `A matchday lobby is open (PIN ${league.live_pin}).`
                  : "You run this league."}
              </p>
              <Link to="/leagues/$id/manage" params={{ id }} className={primary}>
                Manage league
              </Link>
            </>
          )}

          {action === "registered" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-xl italic uppercase text-volt">✓ You're registered</p>
              {!seasonOver && (
                <ConfirmAction
                  title="Leave this league?"
                  body="Your points leave the official table. You can register again while the season is open."
                  confirmLabel="Leave league"
                  danger
                  disabled={busy}
                  onConfirm={() => void withdraw()}
                  className={quiet}
                >
                  Withdraw
                </ConfirmAction>
              )}
            </div>
          )}

          {action === "register" && (
            <>
              <p className="text-sm text-foreground/70">
                Register to earn league points. Games you already played here count too.
              </p>
              <button
                type="button"
                onClick={() => void register()}
                disabled={busy}
                className={league.live_pin ? secondary : primary}
              >
                {busy ? "Registering…" : "Register"}
              </button>
            </>
          )}

          {action === "sign-in" && (
            <>
              <p className="text-sm text-foreground/70">
                Sign in to register and earn league points.
              </p>
              <button
                type="button"
                onClick={signIn}
                className={league.live_pin ? secondary : primary}
              >
                Sign in to register
              </button>
            </>
          )}

          {action === "code-required" && (
            <p className="text-sm text-foreground/70">
              This league is private. Ask the host for the league code, then enter it on the{" "}
              <Link to="/arena" search={{ tab: "leagues" }} className="text-volt underline">
                leagues page
              </Link>
              .
            </p>
          )}

          {action === "removed" && (
            <p className="text-sm text-foreground/70">
              The host removed you from this league. Ask them if you'd like to rejoin.
            </p>
          )}

          {action === "closed" && (
            <p className="text-sm text-foreground/70">
              {seasonOver
                ? "The season is over. These are the final standings."
                : "This league isn't taking new players yet."}
            </p>
          )}
        </section>

        {seasonOver && podium.length > 0 && <LeaguePodium rows={podium} />}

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

        <MatchdayList matchdays={matchdays} />
      </div>
    </LeagueShell>
  );
}
