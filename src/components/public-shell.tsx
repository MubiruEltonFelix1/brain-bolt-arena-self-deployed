import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useAuthState } from "@/lib/auth-state";
import { authSearch, currentInternalPath, rememberReturnIntent } from "@/lib/return-intent";

/**
 * Chrome for pages anyone can open (league pages, the league hub). No auth
 * gate: signed-out visitors see the page and a Sign in link that brings them
 * back to where they were.
 */
export function PublicShell({ children, path }: { children: ReactNode; path?: string }) {
  const navigate = useNavigate();
  const { user, status } = useAuthState();
  const signedIn = status === "authenticated" && user != null;

  function signIn() {
    const destination = path ?? (currentInternalPath() || "/leagues");
    rememberReturnIntent({ path: destination, reason: "sign-in" });
    void navigate({ to: "/auth", search: authSearch(destination, "sign-in") });
  }

  const link =
    "inline-flex min-h-11 items-center px-2 font-mono text-xs uppercase text-foreground/70 hover:text-volt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav
        aria-label="Main"
        className="sticky top-0 z-50 flex items-center justify-between gap-3 px-4 sm:px-6 py-2 bg-background/85 backdrop-blur-md border-b border-border"
      >
        <Link to="/" className="flex min-w-0 items-center gap-2 py-1">
          <div className="size-7 shrink-0 bg-volt grid place-items-center skew-x-[-12deg]">
            <span className="font-display text-background text-base italic">B</span>
          </div>
          <span className="font-display text-xl italic tracking-tight">BRAINBOLT</span>
        </Link>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link to="/leagues" className={link}>
            Leagues
          </Link>
          {signedIn ? (
            <Link to="/profile" className={link}>
              Profile
            </Link>
          ) : (
            <button type="button" onClick={signIn} disabled={status === "loading"} className={link}>
              Sign in
            </button>
          )}
        </div>
      </nav>
      <main>{children}</main>
    </div>
  );
}
