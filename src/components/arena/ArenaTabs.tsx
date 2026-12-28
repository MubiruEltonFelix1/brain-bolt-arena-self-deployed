import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PublicShell } from "@/components/public-shell";
const tabStyle =
  "inline-flex justify-center items-center min-h-11 border-b-2 border-transparent hover:text-volt aria-[current=page]:border-volt aria-[current=page]:text-volt";

export function ArenaTabs({
  tab,
  creator,
  collection,
  discover,
  onNavigate,
}: {
  tab?: string;
  creator?: string;
  collection?: string;
  discover?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav
      aria-label="Arena sections"
      className="grid grid-cols-4 text-center md:flex md:gap-x-5 border-b border-border text-xs sm:text-sm font-semibold text-foreground/70"
    >
      {(
        [
          { name: "Discover", search: {}, active: discover },
          {
            name: "Collections",
            search: { tab: "collections" },
            active: tab === "collections" || !!collection,
          },
          {
            name: "Creators",
            search: { tab: "creators" },
            active: tab === "creators" || !!creator,
          },
          { name: "Live Games", search: { tab: "live" }, active: tab === "live" },
        ] as const
      ).map((t) => (
        <Link
          key={t.name}
          to="/arena"
          search={t.search}
          activeOptions={{ exact: true }}
          aria-current={t.active ? "page" : undefined}
          className={tabStyle}
          onClick={onNavigate}
        >
          {t.name}
        </Link>
      ))}
      <Link to="/bolt/$room" params={{ room: "play" }} className={tabStyle + " text-volt"}>
        <span className="hidden md:inline">BrainBolt&nbsp;</span>Play
      </Link>
      <Link
        to="/arena"
        search={{ tab: "leagues" }}
        aria-current={tab === "leagues" ? "page" : undefined}
        className={tabStyle}
      >
        Leagues
      </Link>
      <Link to="/training" className={tabStyle}>
        Training
      </Link>
      <Link
        to="/arena"
        search={{ tab: "saved" }}
        aria-current={tab === "saved" ? "page" : undefined}
        className={tabStyle}
      >
        Saved
      </Link>
    </nav>
  );
}

export function LeagueShell({ children, path }: { children: ReactNode; path?: string }) {
  return (
    <PublicShell path={path}>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-8 pt-6 space-y-8">
        <Link to="/arena" className="block font-display italic uppercase text-4xl">
          Arena<span className="text-volt">.</span>
        </Link>
        <ArenaTabs tab="leagues" />
      </div>
      <div className="pb-20">{children}</div>
    </PublicShell>
  );
}
