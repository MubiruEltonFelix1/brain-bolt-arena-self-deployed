import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PublicShell } from "@/components/public-shell";
import { Compass, Zap, Radio, Trophy, UserRound } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { listPublicLeagues } from "@/lib/leagues/api";

const destinations = [
  { label: "Discover", icon: Compass, tab: undefined },
  { label: "Play", icon: Zap, tab: "play" },
  { label: "Live Games", icon: Radio, tab: "live" },
  { label: "Leagues", icon: Trophy, tab: "leagues" },
  { label: "My Arena", icon: UserRound, tab: "me" },
] as const;

export function ArenaTabs({ tab, onNavigate }: { tab?: string; onNavigate?: () => void }) {
  const live = useQuery({
    queryKey: ["arena", "live-leagues"],
    queryFn: listPublicLeagues,
    refetchInterval: 30000,
    staleTime: 20000,
    retry: 1,
  });
  const active =
    tab === "training" || tab === "ai"
      ? "play"
      : tab === "saved"
        ? "me"
        : destinations.some((d) => d.tab === tab)
          ? tab
          : undefined;
  const showLive = live.isSuccess && live.data.some((l) => l.is_live);
  return (
    <nav
      aria-label="Arena sections"
      className="flex justify-start gap-0 min-[360px]:gap-1 md:gap-5 lg:gap-7 border-b border-white/15"
    >
      {destinations.map(({ label, icon: Icon, tab: key }) => (
        <Link
          key={label}
          to="/arena"
          search={key ? { tab: key } : {}}
          activeOptions={{ exact: true }}
          aria-label={label}
          aria-current={active === key ? "page" : undefined}
          onClick={onNavigate}
          className="min-w-0 flex items-center justify-center w-1/5 max-w-[72px] md:w-auto md:max-w-none min-h-14 border-b-2 transition-colors border-transparent aria-[current=page]:border-volt aria-[current=page]:text-volt hover:text-volt font-semibold text-[clamp(10px,2.8vw,12px)] md:text-sm lg:text-[15px]"
        >
          <span
            className={
              "flex flex-col md:flex-row gap-1 md:gap-2 items-center whitespace-nowrap " +
              (key === "play" ? "md:px-3 md:py-1.5 md:bg-volt/10 md:rounded-full md:text-volt" : "")
            }
          >
            <Icon
              aria-hidden
              className={"size-[18px] lg:size-5 " + (key === "play" ? "text-volt" : "")}
            />
            {key === "live" ? (
              <span className="inline-flex items-center gap-1">
                Live<span className="hidden md:inline">Games</span>
                {showLive && (
                  <span
                    className="size-1.5 rounded-full bg-red-500"
                    title="Live matches available"
                  />
                )}
              </span>
            ) : (
              label
            )}
          </span>
        </Link>
      ))}
    </nav>
  );
}

export function LeagueShell({ children, path }: { children: ReactNode; path?: string }) {
  return (
    <PublicShell path={path}>
      <div className="mx-auto max-w-[1400px] px-4 md:px-8 pt-6 space-y-8">
        <Link to="/arena" className="block font-display italic uppercase text-4xl">
          Arena<span className="text-volt">.</span>
        </Link>
        <ArenaTabs tab="leagues" />
      </div>
      <div className="pb-20">{children}</div>
    </PublicShell>
  );
}
