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
        <div className="max-w-4xl mx-auto px-5 py-10 space-y-10">
          {/* Everything below the PIN is secondary: equal, compact, tappable rows. */}
          <section
            aria-labelledby="more-ways"
            className="space-y-3 animate-float [animation-delay:60ms]"
          >
            <h2
              id="more-ways"
              className="font-mono text-[10px] uppercase tracking-widest text-foreground/60"
            >
              More ways to play
            </h2>
            <ul className="grid sm:grid-cols-3 gap-2">
              <PlayTile
                to="/arena"
                accent="volt"
                title="Arena"
                body="Play solo at your own pace and chase your best score."
              />
              <PlayTile
                to="/training"
                accent="cyan-jolt"
                title="Training"
                body="Explore the formats and practice both game modes."
              />
              <PlayTile
                to="/leagues"
                accent="pink-shock"
                title="Leagues"
                body="Register once, play every matchday, climb the season table."
              />
            </ul>
          </section>

          <section
            aria-labelledby="how-it-works"
            className="space-y-3 animate-float [animation-delay:90ms]"
          >
            <h2
              id="how-it-works"
              className="font-mono text-[10px] uppercase tracking-widest text-foreground/60"
            >
              How it works
            </h2>
            <ol className="grid grid-cols-3 gap-2">
              {[
                ["01", "Host shows a PIN"],
                ["02", "You join on any device"],
                ["03", "Answer fast, score higher"],
              ].map(([n, text]) => (
                <li key={n} className="rounded-2xl bg-card border border-border p-3">
                  <span className="block font-display text-2xl italic text-volt leading-none">
                    {n}
                  </span>
                  <span className="mt-2 block text-xs text-foreground/70 leading-snug">{text}</span>
                </li>
              ))}
            </ol>
          </section>

          <section
            aria-labelledby="host-your-own"
            className="rounded-2xl border border-border bg-card p-5 space-y-3 animate-float [animation-delay:120ms]"
          >
            <div>
              <h2 id="host-your-own" className="font-display text-2xl italic uppercase">
                Host your own game
              </h2>
              <p className="text-sm text-foreground/60 mt-1">
                Build a quiz in minutes, or let AI draft it from a topic or document.
              </p>
            </div>
            {signedIn ? (
              <Link
                to="/dashboard"
                className="flex min-h-12 w-full items-center justify-center border-2 border-volt text-volt font-display text-lg uppercase italic hover:bg-volt hover:text-background transition-colors"
              >
                Go to your quizzes
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => startSignIn("host")}
                className="flex min-h-12 w-full items-center justify-center border-2 border-volt text-volt font-display text-lg uppercase italic hover:bg-volt hover:text-background transition-colors"
              >
                Sign in to host
              </button>
            )}
            <Link
              to="/request-hosting"
              className="block text-center min-h-11 pt-2 font-mono text-[10px] uppercase tracking-widest text-foreground/50 hover:text-volt"
            >
              Need hosting access? Request it →
            </Link>
          </section>
        </div>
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

const TILE_ACCENT = {
  volt: { bar: "bg-volt", text: "text-volt", hover: "hover:border-volt" },
  "cyan-jolt": { bar: "bg-cyan-jolt", text: "text-cyan-jolt", hover: "hover:border-cyan-jolt" },
  "pink-shock": { bar: "bg-pink-shock", text: "text-pink-shock", hover: "hover:border-pink-shock" },
} as const;

/** One secondary way to play: the whole row is the link. */
function PlayTile({
  to,
  accent,
  title,
  body,
}: {
  to: "/arena" | "/training" | "/leagues";
  accent: keyof typeof TILE_ACCENT;
  title: string;
  body: string;
}) {
  const a = TILE_ACCENT[accent];
  return (
    <li>
      <Link
        to={to}
        className={`group flex items-center gap-4 rounded-2xl bg-card border border-border p-4 transition-colors ${a.hover} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt`}
      >
        <span aria-hidden="true" className={`h-10 w-1.5 shrink-0 skew-x-[-12deg] ${a.bar}`} />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl italic uppercase leading-none">{title}</span>
          <span className="mt-1 block text-sm text-foreground/60">{body}</span>
        </span>
        <span
          aria-hidden="true"
          className={`font-mono text-sm ${a.text} transition-transform group-hover:translate-x-0.5`}
        >
          →
        </span>
      </Link>
    </li>
  );
}
