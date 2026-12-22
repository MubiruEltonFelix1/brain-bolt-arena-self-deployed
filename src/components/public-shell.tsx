import type { ReactNode } from "react";
import { SiteNav } from "@/components/site-nav";

/**
 * Chrome for pages anyone can open (league pages, the league hub). No auth
 * gate; the shared nav's Sign in brings visitors back to `path`.
 */
export function PublicShell({ children, path }: { children: ReactNode; path?: string }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav signInPath={path} />
      <main>{children}</main>
    </div>
  );
}
