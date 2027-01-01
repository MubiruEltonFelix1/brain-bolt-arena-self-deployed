import { PlayOptions } from "@/components/product/PlayOptions";
import { Explore } from "@/components/product/Explore";
import "@fontsource/lilita-one/latin-400.css";
import { ArrowRight } from "lucide-react";
import { GameScanner } from "@/components/game-scanner";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { describeGameCode, lookupGameCode, type GameCodeLookup } from "@/lib/game-code";
import { authSearch, rememberReturnIntent } from "@/lib/return-intent";
import { useAuthState } from "@/lib/auth-state";
import { leagueCodePath } from "@/lib/leagues/code";
import { SiteNav } from "@/components/site-nav";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lookup, setLookup] = useState<GameCodeLookup | null>(null);

  // The landing page stays usable while the session is still being restored,
  // and an undeterminable session must not hide the sign-in controls. Only a
  // definitively signed-in visitor gets the account navigation.
  const { user, status } = useAuthState();
  const signedIn = status === "authenticated" && user != null;

  async function handleJoin(clean: string) {
    if (submitting) return;
    if (clean.length < 4) {
      toast.error("Enter the whole Game PIN", {
        description: "Your host's Game PIN is the number on their screen.",
      });
      return;
    }
    setSubmitting(true);
    setLookup(null);
    let info: GameCodeLookup | null = null;
    try {
      info = await lookupGameCode(clean);
    } catch {
      setSubmitting(false);
      toast.error("We couldn't check that Game PIN", {
        description: "Check your connection and try again.",
      });
      return;
    }
    setSubmitting(false);
    if (!info) {
      toast.error("No game found with that PIN", {
        description: "Check the digits on the host's screen and try again.",
      });
      return;
    }
    if (info.session_status === "ended") {
      setLookup(info);
      toast.error("That game has already finished", {
        description: "Ask your host to start a new one.",
      });
      return;
    }
    // A scheduled competition whose lobby is open behaves exactly like a hosted
    // lobby — we only explain the difference, we never fork the flow.
    setLookup(info);
    navigate({ to: "/join/$code", params: { code: clean } });
  }

  /**
   * Voluntary sign-in from the landing page. When a Game PIN is already typed
   * in, the join page IS the intended destination, so the PIN is carried
   * through the sign-in instead of dropping the player on the dashboard.
   */
  function startSignIn(reason: "host" | "sign-in") {
    // Guards the brief window before the auth store settles: a signed-in
    // visitor who triggers this would be bounced straight back here.
    if (signedIn) return;
    const clean = code.replace(/\D/g, "");
    const destination = /^\d{6}$/.test(clean)
      ? `/join/${clean}`
      : reason === "host"
        ? "/hosting"
        : "/";
    rememberReturnIntent({ path: destination, reason });
    void navigate({ to: "/auth", search: authSearch(destination, reason) });
  }

  return (
    <div className="island min-h-screen bg-background text-foreground">
      {/* Sign-in from the nav carries a typed Game PIN through (startSignIn). */}
      <SiteNav onSignIn={startSignIn} />

      <main>
        <section className="island-hero">
          <picture className="contents">
            <source media="(orientation: portrait)" srcSet="/island-mobile.webp" />
            <img src="/island.webp" className="island-scene" alt="" fetchPriority="high" />
          </picture>
          <div className="island-join">
            <h1>
              Ready to <span>play?</span>
            </h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleJoin(code);
              }}
              className="space-y-3 mb-3"
            >
              <input
                id="game-pin"
                type="text"
                inputMode="numeric"
                placeholder="Enter game PIN"
                autoComplete="off"
                aria-label="Game PIN"
                value={code}
                disabled={submitting}
                onChange={(e) => {
                  setLookup(null);
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 8));
                }}
                className="w-full rounded-2xl border-2 border-white/85 bg-slate-900/90 px-6 text-xl font-semibold placeholder:text-white/85 focus:border-volt focus:outline-none focus:ring-4 focus:ring-volt/20"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-2xl bg-volt text-black flex items-center justify-center gap-3 text-2xl font-black hover:brightness-110 active:scale-95 transition-transform disabled:opacity-60"
              >
                {submitting ? (
                  "Joining game…"
                ) : (
                  <>
                    Join game <ArrowRight strokeWidth={3} aria-hidden />
                  </>
                )}
              </button>
              {lookup && (
                <div role="status" className="border border-border bg-card p-4 text-left space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-volt">
                    {describeGameCode(lookup).label}
                  </p>
                  <p className="text-sm text-foreground/75">{describeGameCode(lookup).detail}</p>
                </div>
              )}
            </form>

            <GameScanner
              disabled={submitting}
              onPin={(pin) => {
                setCode(pin);
                void handleJoin(pin);
              }}
            />
            <p className="mt-2 text-white/85">
              No PIN?{" "}
              <Link to="/arena" className="font-bold text-white hover:text-volt">
                Explore Arena
              </Link>
            </p>
            <LeagueCodeEntry />
          </div>
        </section>
        <Explore />
        <PlayOptions signedIn={signedIn} onSignIn={() => startSignIn("host")} />
      </main>
    </div>
  );
}

/**
 * A league code is letters, a Game PIN is digits. Keeping them in separate
 * fields means the PIN field stays a fast numeric keypad on phones.
 */
function LeagueCodeEntry() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full min-h-11 text-center text-sm text-white/80 hover:text-volt"
      >
        Have a league code? →
      </button>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const path = leagueCodePath(value);
    if (!path) {
      setError("League codes look like LG-7KQ2-XMP4.");
      return;
    }
    void navigate({ to: path as never });
  }

  return (
    <form onSubmit={submit} noValidate className="border border-border bg-card p-4 space-y-2">
      <label
        htmlFor="landing-league-code"
        className="block font-mono text-[10px] uppercase tracking-widest text-foreground/60"
      >
        League code
      </label>
      <div className="flex gap-2">
        <input
          id="landing-league-code"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            if (error) setError(null);
          }}
          placeholder="LG-XXXX-XXXX"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={16}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "landing-league-code-error" : undefined}
          className="flex-1 min-w-0 min-h-12 bg-background border-2 border-border px-3 font-display text-xl tracking-[0.1em] uppercase focus:outline-none focus:border-volt"
        />
        <button
          type="submit"
          className="min-h-12 bg-volt text-background font-display text-lg uppercase italic px-5 skew-cta"
        >
          Go
        </button>
      </div>
      {error && (
        <p id="landing-league-code-error" role="alert" className="text-xs text-pink-shock">
          {error}
        </p>
      )}
    </form>
  );
}
