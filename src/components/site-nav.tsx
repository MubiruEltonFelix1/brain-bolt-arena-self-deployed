import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthState, signOutUser } from "@/lib/auth-state";
import { useHostStatus } from "@/hooks/use-host-status";
import { authSearch, currentInternalPath, rememberReturnIntent } from "@/lib/return-intent";

import {
  CircleUserRound,
  Compass,
  House,
  Library,
  Menu,
  Plus,
  Radio,
  Trophy,
  ChevronDown,
} from "lucide-react";

export type NavViewer = { signedIn: boolean; canHost: boolean; isAdmin: boolean };

export function accountLinks(v: NavViewer) {
  const links = [
    { to: "/", label: "Join game" },
    { to: "/leagues", label: "Leagues" },
  ];
  if (v.signedIn) {
    links.push({ to: "/profile", label: "Profile" }, { to: "/settings", label: "Settings" });
    if (v.isAdmin) links.push({ to: "/admin", label: "Admin" });
  }
  return links;
}

export function hostLinks(v: NavViewer) {
  if (!v.signedIn) return [];
  return [
    v.canHost || v.isAdmin
      ? { to: "/dashboard", label: "Choose a quiz to host" }
      : { to: "/request-hosting", label: "Request hosting access" },
    { to: "/leagues", label: "Leagues" },
  ];
}

export function showBottomBar(path: string) {
  return !/^\/(host|quizzes)\//.test(path);
}

function Disclosure({
  label,
  trigger,
  children,
  bottom = false,
}: {
  label: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
  bottom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="relative">
      <div ref={root}>
        <button
          type="button"
          ref={button}
          aria-label={label}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-11 min-w-11 w-full flex items-center justify-center hover:text-volt aria-expanded:text-volt"
        >
          {trigger}
        </button>
        {open && (
          <div
            className={
              "absolute z-50 w-56 rounded-2xl border border-border bg-card p-2 shadow-2xl max-h-[65dvh] overflow-y-auto " +
              (bottom ? "bottom-full right-0 mb-3" : "top-full right-0 mt-2")
            }
            onClick={() => setOpen(false)}
          >
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

function isActive(to: string, pathname: string) {
  return to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
}

export function SiteNav({
  title,
  signInPath,
  onSignIn,
}: {
  /** Page name shown in the account menu. */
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
  function signIn(reason: "sign-in" | "host") {
    if (onSignIn) return onSignIn(reason);
    const path = signInPath ?? (currentInternalPath() || "/");
    rememberReturnIntent({ path, reason });
    void navigate({ to: "/auth", search: authSearch(path, reason) });
  }

  async function signOut() {
    try {
      await signOutUser();
      toast.success("Signed out");
      await navigate({ to: "/" });
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  }

  const authPending = status === "loading";
  const bottom = showBottomBar(pathname);
  const action =
    "min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-bold text-sm bg-volt text-background hover:brightness-90";
  const cell = "flex flex-col items-center justify-center gap-1 text-[11px] font-semibold min-h-14";
  const row =
    "block rounded-lg px-3 py-3 text-sm font-medium hover:bg-foreground/10 aria-[current=page]:text-volt";
  const host = (mobile: boolean) => {
    const trigger = mobile ? (
      <span className={cell}>
        <Radio size={20} />
        Host
      </span>
    ) : (
      <span className="inline-flex items-center gap-1">
        Host <ChevronDown size={14} />
      </span>
    );
    if (!signedIn)
      return (
        <button type="button" disabled={authPending} onClick={() => signIn("host")}>
          {trigger}
        </button>
      );
    return (
      <Disclosure key={pathname} label="Host" trigger={trigger} bottom={mobile}>
        {hostLinks(viewer).map((l) => (
          <Link key={l.to} to={l.to as never} className={row}>
            {l.label}
          </Link>
        ))}
      </Disclosure>
    );
  };
  const link = (
    to: "/" | "/arena" | "/leagues" | "/dashboard" | "/create",
    label: string,
    Icon: typeof House,
    mobile = false,
  ) => {
    const active = isActive(to, pathname);
    return (
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={
          (mobile ? cell : "inline-flex min-h-11 items-center gap-2") +
          " hover:text-volt " +
          (active ? "text-volt" : "text-foreground/75")
        }
      >
        <Icon size={mobile ? 20 : 17} aria-hidden />
        {label}
      </Link>
    );
  };
  return (
    <>
      <nav
        aria-label="Main"
        className="sticky top-0 z-50 flex items-center gap-4 md:gap-7 px-4 sm:px-6 py-2 bg-background/95 backdrop-blur-md border-b border-border text-sm font-semibold"
      >
        <Link to="/" aria-label="BrainBolt home" className="flex items-center gap-2 min-h-11">
          <span className="size-7 bg-volt text-background grid place-items-center -skew-x-12 font-display italic">
            B
          </span>
          <span className="font-display text-xl italic tracking-tight">BRAINBOLT</span>
        </Link>
        <div className="hidden md:flex items-center gap-6">
          {link("/arena", "Arena", Compass)}
          {host(false)}
          {signedIn && link("/dashboard", "Library", Library)}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <Link to="/create" className={action + " hidden md:inline-flex"}>
              <Plus size={18} />
              Create
            </Link>
          ) : (
            <>
              <Link to="/" className={action + " hidden md:inline-flex"}>
                Join game
              </Link>
              <button
                type="button"
                disabled={authPending}
                onClick={() => signIn("sign-in")}
                className="min-h-11 px-2 hover:text-volt"
              >
                Sign in
              </button>
            </>
          )}
          <Disclosure
            key={pathname}
            label={signedIn ? "Account and more" : "More destinations"}
            trigger={signedIn ? <CircleUserRound size={26} /> : <Menu size={22} />}
          >
            {title && <p className="truncate px-3 py-2 text-xs text-foreground/60">{title}</p>}
            {!bottom && (
              <div className="md:hidden">
                <Link to="/arena" className={row}>
                  Arena
                </Link>
                <Link to="/dashboard" className={row}>
                  Library
                </Link>
                <Link to="/create" className={row}>
                  Create
                </Link>
              </div>
            )}
            {accountLinks(viewer).map((l) => (
              <Link
                key={l.to}
                className={row}
                to={l.to as never}
                aria-current={isActive(l.to, pathname) ? "page" : undefined}
              >
                {l.label}
              </Link>
            ))}
            {signedIn && (
              <button className={row + " w-full text-left text-pink-shock"} onClick={signOut}>
                Sign out
              </button>
            )}
          </Disclosure>
        </div>
      </nav>
      {bottom && (
        <nav
          aria-label="Quick navigation"
          className={
            "bolt-mobile-nav fixed inset-x-0 bottom-0 z-40 grid items-center border-t border-border bg-background/95 backdrop-blur-md pt-1 pb-[calc(4px+env(safe-area-inset-bottom))] md:hidden " +
            (signedIn ? "grid-cols-5" : "grid-cols-4")
          }
        >
          {link("/", signedIn ? "Home" : "Join game", House, true)}
          {link("/arena", "Arena", Compass, true)}
          {signedIn ? (
            <Link to="/create" className={cell + " text-volt"}>
              <span className="rounded-full p-1 bg-volt text-background">
                <Plus size={20} />
              </span>
              Create
            </Link>
          ) : (
            link("/leagues", "Leagues", Trophy, true)
          )}
          {host(true)}
          {signedIn && link("/dashboard", "Library", Library, true)}
        </nav>
      )}
    </>
  );
}
