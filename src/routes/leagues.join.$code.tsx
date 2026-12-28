import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { LeagueShell } from "@/components/arena/ArenaTabs";
import { EmptyState, SkeletonList } from "@/components/EmptyState";
import { useAuthState } from "@/lib/auth-state";
import { authSearch, rememberReturnIntent } from "@/lib/return-intent";
import { registerForLeague, resolveLeagueCode, type LeagueCodePreview } from "@/lib/leagues/api";
import { formatLeagueCode, isValidLeagueCode, normalizeLeagueCode } from "@/lib/leagues/code";
import { registrationAction } from "@/lib/leagues/registration";
import { LEAGUE_STATUS_LABEL } from "@/lib/leagues/season";
import { toastLeagueError } from "@/lib/leagues/errors";
import { logActionError } from "@/lib/errors";

export const Route = createFileRoute("/leagues/join/$code")({
  component: LeagueCodePage,
  head: () => ({
    meta: [
      { title: "Join a league · BrainBolt" },
      { name: "description", content: "You've been invited to a BrainBolt league." },
      // Invite links are personal; keep them out of search results.
      { name: "robots", content: "noindex" },
    ],
  }),
});

type LoadState = "loading" | "ready" | "missing" | "error";

function LeagueCodePage() {
  const { code: raw } = Route.useParams();
  const navigate = useNavigate();
  const code = normalizeLeagueCode(raw);
  const { user, status: authStatus } = useAuthState();
  const signedIn = authStatus === "authenticated" && user != null;
  const [preview, setPreview] = useState<LeagueCodePreview | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [busy, setBusy] = useState(false);

  // One canonical URL per code, so sign-in can return here.
  useEffect(() => {
    if (isValidLeagueCode(code) && code !== raw) {
      void navigate({ to: "/leagues/join/$code", params: { code }, replace: true });
    }
  }, [code, raw, navigate]);

  const load = useCallback(async () => {
    if (!isValidLeagueCode(code)) {
      setState("missing");
      return;
    }
    try {
      const p = await resolveLeagueCode(code);
      setPreview(p);
      setState(p ? "ready" : "missing");
    } catch (e) {
      logActionError(e, "resolve league code");
      setState("error");
    }
  }, [code]);

  useEffect(() => {
    if (authStatus === "loading") return;
    void load();
  }, [load, authStatus, user?.id]);

  function signIn() {
    const path = `/leagues/join/${code}`;
    rememberReturnIntent({ path, reason: "sign-in" });
    void navigate({ to: "/auth", search: authSearch(path, "sign-in") });
  }

  async function register() {
    if (!preview) return;
    setBusy(true);
    try {
      await registerForLeague(preview.league_id, code);
      toast.success(`You're in ${preview.name}`, {
        description: "Your games in this league now count.",
      });
      void navigate({ to: "/leagues/$id", params: { id: preview.league_id } });
    } catch (e) {
      toastLeagueError(e, { context: "register with league code", retry: register });
      void load();
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") {
    return (
      <LeagueShell>
        <div className="max-w-md mx-auto px-5 py-12">
          <SkeletonList rows={1} height="h-64" />
        </div>
      </LeagueShell>
    );
  }

  if (state !== "ready" || !preview) {
    return (
      <LeagueShell>
        <div className="max-w-md mx-auto px-5 py-12">
          {state === "error" ? (
            <EmptyState
              eyebrow="Connection"
              title="Can't check that code"
              body="Check your connection and try again."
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
              eyebrow={isValidLeagueCode(code) ? formatLeagueCode(code) : "League code"}
              title="No league with that code"
              body="Check the code with your host. Codes look like LG-7KQ2-XMP4, and an old code stops working when the host makes a new one."
            >
              <Link
                to="/arena"
                search={{ tab: "leagues" }}
                className="bg-volt text-background font-display text-lg px-6 py-3 skew-cta"
              >
                TRY ANOTHER CODE
              </Link>
            </EmptyState>
          )}
        </div>
      </LeagueShell>
    );
  }

  const registered = preview.viewer_registration_status === "active";
  const action = registrationAction({
    signedIn,
    isOwner: false,
    status: preview.viewer_registration_status,
    registrationOpen: preview.registration_open,
    requiresCode: false,
  });
  // A private league page is only visible to registered players.
  const canOpenPage = preview.visibility === "public" || registered;
  const primary =
    "inline-flex w-full min-h-14 items-center justify-center bg-volt text-background font-display text-xl uppercase italic px-6 skew-cta active:scale-95 transition-transform disabled:opacity-50";
  const secondary =
    "inline-flex w-full min-h-12 items-center justify-center border-2 border-volt text-volt font-display text-lg uppercase italic px-6 hover:bg-volt hover:text-background transition-colors disabled:opacity-50";
  const live = preview.live_pin;

  return (
    <LeagueShell>
      <div className="max-w-md mx-auto px-5 py-10 space-y-6">
        <article className="relative overflow-hidden border-2 border-volt bg-card">
          {preview.cover_image_url && (
            <img src={preview.cover_image_url} alt="" className="w-full max-h-40 object-cover" />
          )}
          <div className="p-6 space-y-5">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
                {preview.visibility === "private" ? "Private league" : "League"} ·{" "}
                {formatLeagueCode(preview.code)}
              </p>
              <h1 className="font-display text-4xl italic uppercase leading-[0.95] break-words">
                {preview.name}
              </h1>
              {preview.description && (
                <p className="text-sm text-foreground/70">{preview.description}</p>
              )}
              <p className="font-mono text-[10px] uppercase text-foreground/50">
                {LEAGUE_STATUS_LABEL[preview.effective_status]} · {preview.registered_count}{" "}
                registered
              </p>
            </div>

            <div className="space-y-3" aria-live="polite">
              {live && (
                <Link to="/join/$code" params={{ code: live }} className={primary}>
                  Join lobby · PIN {live}
                </Link>
              )}

              {action === "registered" && (
                <>
                  <p className="font-display text-lg italic uppercase text-volt">
                    ✓ You're registered
                  </p>
                  <Link
                    to="/leagues/$id"
                    params={{ id: preview.league_id }}
                    className={live ? secondary : primary}
                  >
                    Open league
                  </Link>
                </>
              )}

              {action === "register" && (
                <>
                  <p className="text-sm text-foreground/70">
                    Register to earn league points. Games you already played here count too.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void register()}
                    className={live ? secondary : primary}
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
                  <button type="button" onClick={signIn} className={live ? secondary : primary}>
                    Sign in to register
                  </button>
                </>
              )}

              {action === "removed" && (
                <p className="text-sm text-foreground/70">
                  The host removed you from this league. Ask them if you'd like to rejoin.
                </p>
              )}

              {action === "closed" && (
                <p className="text-sm text-foreground/70">
                  {preview.effective_status === "completed"
                    ? "This season is over."
                    : "This league isn't taking players yet. Check back when the host opens registration."}
                </p>
              )}

              {canOpenPage && action !== "registered" && (
                <Link
                  to="/leagues/$id"
                  params={{ id: preview.league_id }}
                  className="block text-center min-h-11 pt-3 font-mono text-xs uppercase text-foreground/60 hover:text-volt"
                >
                  View standings →
                </Link>
              )}
            </div>
          </div>
        </article>
      </div>
    </LeagueShell>
  );
}
