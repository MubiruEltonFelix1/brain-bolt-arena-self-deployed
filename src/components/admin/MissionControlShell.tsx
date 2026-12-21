import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LogOut, Menu } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signOutUser } from "@/lib/auth-state";
import { logActionError } from "@/lib/errors";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { type SectionKey, SECTIONS } from "./types";
import { SectionNav, type NavBadges } from "./SectionNav";
import { ErrorBoundary } from "./ErrorBoundary";

/**
 * Polls the counts shown next to nav items: pending host requests on Users
 * and running games on Live Sessions. One lightweight RPC every 60 seconds.
 */
function useNavBadges(): NavBadges {
  const [badges, setBadges] = useState<NavBadges>({});
  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await supabase.rpc("admin_platform_stats");
      if (!active) return;
      if (error) {
        logActionError(error, "admin nav badges");
        return;
      }
      const row = ((data as unknown as Array<Record<string, number>> | null) ?? [])[0];
      if (!row) return;
      setBadges({
        users: { count: Number(row.pending_host_requests ?? 0), tone: "alert" },
        live: { count: Number(row.live_sessions ?? 0), tone: "live" },
      });
    }
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);
  return badges;
}

function Brand() {
  return (
    <Link
      to="/admin"
      className="flex min-w-0 items-center gap-2 focus-visible:outline-2 focus-visible:outline-volt"
    >
      <div className="grid size-7 shrink-0 skew-x-[-12deg] place-items-center bg-volt">
        <span className="font-display text-base italic text-background">B</span>
      </div>
      <span className="font-display text-xl italic tracking-tight">BRAINBOLT</span>
      <span className="hidden truncate font-mono text-[10px] uppercase tracking-widest text-pink-shock sm:inline">
        Mission Control
      </span>
    </Link>
  );
}

/**
 * Standalone admin layout. It deliberately does not use the site-wide
 * HostShell navigation; "Back to BrainBolt" returns to the normal app.
 *
 * Desktop: sticky top bar + persistent sidebar. Mobile: the sidebar moves
 * into a slide-out menu opened from the top bar.
 */
export function MissionControlShell({
  activeSection,
  userEmail,
  children,
}: {
  activeSection: SectionKey;
  userEmail?: string | null;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const badges = useNavBadges();
  const [menuOpen, setMenuOpen] = useState(false);
  const section = SECTIONS[activeSection];

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      toast.success("Signed out");
      await navigate({ to: "/" });
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open section menu"
          className="-ml-1 inline-flex size-10 items-center justify-center border border-border text-foreground/70 hover:border-volt hover:text-volt md:hidden"
        >
          <Menu className="size-4" />
        </button>
        <Brand />
        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 border border-border px-3 py-2 font-mono text-[11px] uppercase text-foreground/80 transition-colors hover:border-volt hover:text-volt focus-visible:outline-2 focus-visible:outline-volt"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Back to BrainBolt</span>
            <span className="sm:hidden">Exit</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="hidden items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase text-foreground/50 transition-colors hover:text-pink-shock focus-visible:outline-2 focus-visible:outline-pink-shock sm:inline-flex"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 flex-col overflow-y-auto border-r border-border bg-background md:flex">
          <SectionNav activeSection={activeSection} badges={badges} />
          {userEmail && (
            <p
              className="mt-auto truncate border-t border-border px-4 py-3 font-mono text-[10px] uppercase text-foreground/35"
              title={userEmail}
            >
              Signed in as {userEmail}
            </p>
          )}
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div>
              <h1 className="font-display text-3xl italic uppercase tracking-tight sm:text-4xl">
                {section.label}
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-foreground/55">{section.description}</p>
            </div>
            <ErrorBoundary resetKey={activeSection}>{children}</ErrorBoundary>
          </div>
        </main>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto border-border bg-background p-0">
          <SheetHeader className="border-b border-border px-4 py-4 text-left">
            <SheetTitle className="font-mono text-[10px] uppercase tracking-widest text-pink-shock">
              Mission Control
            </SheetTitle>
          </SheetHeader>
          <SectionNav
            activeSection={activeSection}
            badges={badges}
            onNavigate={() => setMenuOpen(false)}
          />
          <div className="space-y-2 border-t border-border p-4">
            <Link
              to="/dashboard"
              className="flex items-center gap-2 font-mono text-xs uppercase text-foreground/80 hover:text-volt"
            >
              <ArrowLeft className="size-3.5" /> Back to BrainBolt
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="flex items-center gap-2 font-mono text-xs uppercase text-foreground/50 hover:text-pink-shock"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
