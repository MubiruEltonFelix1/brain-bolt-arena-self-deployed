import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthState, signOutUser } from "@/lib/auth-state";
import { useHostStatus } from "@/hooks/use-host-status";
import { authSearch, currentInternalPath, rememberReturnIntent } from "@/lib/return-intent";

/**
 * The one navigation bar for every page outside a live game (join, play and
 * the host control room keep their focused screens). The logo and "Play"
 * always lead to the Game PIN page.
 *
 * Mobile shows exactly one link plus a Menu button, so the bar never wraps or
 * squeezes on a 320px phone. Desktop shows everything inline.
 */

export type NavViewer = { signedIn: boolean; canHost: boolean; isAdmin: boolean };
export type NavLinkItem = { to: string; label: string; tone?: "admin" };

/** Links in display order for this viewer. Pure, so it can be tested. */
export function navLinks(v: NavViewer): NavLinkItem[] {
  // Player destinations first (Play = Game PIN, Arena = solo games, Leagues),
  // then the host's own workspace, named "My quizzes" so it never reads as
  // "quizzes you can play".
  const links: NavLinkItem[] = [
    { to: "/", label: "Play" },
    { to: "/arena", label: "Arena" },
    { to: "/leagues", label: "Leagues" },
  ];
  if (v.signedIn) links.push({ to: "/dashboard", label: v.canHost || v.isAdmin ? "My quizzes" : "Host" });
  if (v.signedIn) {
    links.push({ to: "/profile", label: "Profile" });
    links.push({ to: "/settings", label: "Settings" });
  }
  if (v.signedIn && v.isAdmin) links.push({ to: "/admin", label: "Admin", tone: "admin" });
  return links;
}

/**
 * The single link shown beside the Menu button on phones: "Play" anywhere but
 * the Play page itself, where it is the viewer's next most likely place.
 * `null` means show the Sign in button instead.
 */
export function mobilePrimary(v: NavViewer, pathname: string): NavLinkItem | null {
  if (pathname !== "/") return { to: "/", label: "Play" };
  if (!v.signedIn) return null;
  return { to: "/arena", label: "Arena" };
}

function isActive(to: string, pathname: string) {
  return to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
}

export function SiteNav({
  title,
  signInPath,
  onSignIn,
}: {
  /** Page name shown after the wordmark on wide screens. */
  title?: string;
  /** Where sign-in returns to. Defaults to the current page. */
  signInPath?: string;
  /** Overrides sign-in, e.g. the Play page carries a typed Game PIN through it. */
  onSignIn?: (reason: "sign-in" | "host") => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, status } = useAuthState();
  const signedIn = status === "authenticated" && user != null;
  const { canHost, isAdmin } = useHostStatus();
  const viewer: NavViewer = { signedIn, canHost, isAdmin };
  const links = navLinks(viewer);
  const primary = mobilePrimary(viewer, pathname);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function signIn(reason: "sign-in" | "host") {
    setMenuOpen(false);
    if (onSignIn) return onSignIn(reason);
    const path = signInPath ?? (currentInternalPath() || "/");
    rememberReturnIntent({ path, reason });
    void navigate({ to: "/auth", search: authSearch(path, reason) });
  }

  async function signOut() {
    setMenuOpen(false);
    try {
      await signOutUser();
      toast.success("Signed out");
      await navigate({ to: "/" });
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  }

  const item = (active: boolean, tone?: "admin") =>
    `inline-flex min-h-11 items-center px-2 font-mono text-xs uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt ${
      tone === "admin" ? "text-pink-shock hover:text-pink-shock/80" : active ? "text-volt" : "text-foreground/70 hover:text-volt"
    }`;
  const menuItem = (active: boolean, tone?: "admin") =>
    `block px-3 py-3 font-mono text-xs uppercase focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-volt ${
      tone === "admin"
        ? "text-pink-shock hover:bg-pink-shock hover:text-background"
        : active
          ? "text-volt hover:bg-volt hover:text-background"
          : "text-foreground/80 hover:bg-volt hover:text-background"
    }`;
  const authPending = status === "loading";

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-50 flex items-center justify-between gap-2 px-4 sm:px-6 py-2 bg-background/85 backdrop-blur-md border-b border-border"
    >
      <Link to="/" aria-label="BrainBolt home" className="flex min-w-0 items-center gap-2 py-1.5">
        <div className="size-7 shrink-0 bg-volt grid place-items-center skew-x-[-12deg]">
          <span className="font-display text-background text-base italic">B</span>
        </div>
        <span className="hidden min-[340px]:inline font-display text-xl italic tracking-tight">BRAINBOLT</span>
        {title && (
          <span className="hidden lg:inline font-mono text-xs uppercase text-foreground/40 ml-2 truncate">/ {title}</span>
        )}
      </Link>

      {/* Desktop */}
      <div className="hidden md:flex items-center gap-2">
        {links.map((l) => (
          <Link key={l.to} to={l.to as never} className={item(isActive(l.to, pathname), l.tone)} aria-current={isActive(l.to, pathname) ? "page" : undefined}>
            {l.label}
          </Link>
        ))}
        {signedIn ? (
          <button type="button" onClick={() => void signOut()} className={`${item(false)} text-foreground/50 hover:text-pink-shock`}>
            Sign out
          </button>
        ) : (
          <>
            <button type="button" disabled={authPending} onClick={() => signIn("sign-in")} className={item(false)}>
              Sign in
            </button>
            <button
              type="button"
              disabled={authPending}
              onClick={() => signIn("host")}
              className="ml-1 min-h-10 px-4 border border-volt text-volt font-mono text-xs uppercase hover:bg-volt hover:text-background transition-colors"
            >
              Host
            </button>
          </>
        )}
      </div>

      {/* Mobile: one link + Menu */}
      <div className="flex md:hidden items-center gap-1 shrink-0" ref={menuRef}>
        {primary ? (
          <Link to={primary.to as never} className={item(false)}>
            {primary.label}
          </Link>
        ) : (
          <button type="button" disabled={authPending} onClick={() => signIn("sign-in")} className={item(false)}>
            Sign in
          </button>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Open menu"
            className="inline-flex min-h-11 min-w-11 items-center justify-center border border-border px-3 font-mono text-xs uppercase text-foreground/70 hover:border-volt hover:text-volt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
          >
            Menu
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 top-[calc(100%+0.5rem)] w-56 bg-card border-2 border-border shadow-xl p-1">
              {links.map((l) => (
                <Link key={l.to} to={l.to as never} role="menuitem" onClick={() => setMenuOpen(false)} className={menuItem(isActive(l.to, pathname), l.tone)}>
                  {l.label}
                </Link>
              ))}
              <div className="my-1 border-t border-border" />
              {signedIn ? (
                <button type="button" role="menuitem" onClick={() => void signOut()} className="block w-full text-left px-3 py-3 font-mono text-xs uppercase text-foreground/60 hover:bg-border">
                  Sign out
                </button>
              ) : (
                <>
                  <button type="button" role="menuitem" onClick={() => signIn("sign-in")} className={`w-full text-left ${menuItem(false)}`}>
                    Sign in
                  </button>
                  <button type="button" role="menuitem" onClick={() => signIn("host")} className={`w-full text-left ${menuItem(false)} text-volt`}>
                    Host a game
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
