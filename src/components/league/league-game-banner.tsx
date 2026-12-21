import { joinPromptCopy, type JoinPrompt } from "@/lib/leagues/join-prompt";

/**
 * "This is a league game" notice for the join page and the player lobby.
 * Router- and hook-free so it renders the same on the server and in tests;
 * actions arrive as callbacks.
 */
export function LeagueGameBanner({
  leagueName,
  prompt,
  busy = false,
  onRegister,
  onSignIn,
}: {
  leagueName: string;
  prompt: JoinPrompt;
  busy?: boolean;
  onRegister?: () => void;
  onSignIn?: () => void;
}) {
  const copy = joinPromptCopy(prompt);
  if (!copy) return null;
  const counts = prompt === "counts";
  const button =
    "mt-1 min-h-11 w-full border-2 border-cyan-jolt text-cyan-jolt font-display text-base uppercase italic px-4 hover:bg-cyan-jolt hover:text-background transition-colors disabled:opacity-50";

  return (
    <section
      aria-label="League game"
      aria-live="polite"
      className={`border p-4 space-y-1 text-left ${counts ? "border-volt/50 bg-volt/5" : "border-cyan-jolt/40 bg-cyan-jolt/5"}`}
    >
      <p
        className={`font-mono text-[10px] uppercase tracking-widest ${counts ? "text-volt" : "text-cyan-jolt"}`}
      >
        {counts ? "✓ Counts for your league" : "League game"}
      </p>
      <p className="font-bold leading-tight break-words">{leagueName}</p>
      <p className="text-sm text-foreground/70">{copy}</p>
      {prompt === "register" && onRegister && (
        <button type="button" onClick={onRegister} disabled={busy} className={button}>
          {busy ? "Registering…" : "Register"}
        </button>
      )}
      {prompt === "sign-in-first" && onSignIn && (
        <button type="button" onClick={onSignIn} className={button}>
          Sign in
        </button>
      )}
    </section>
  );
}
