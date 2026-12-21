import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import {
  type SectionKey,
  SECTIONS,
  PLATFORM_SECTIONS,
  OPERATIONS_SECTIONS,
  sectionSearch,
} from "./types";

export type NavBadges = Partial<Record<SectionKey, { count: number; tone: "alert" | "live" }>>;

/**
 * Section navigation. Items are real links (`/admin?section=…`), so they can
 * be opened in a new tab and the browser back button moves between sections.
 */
export function SectionNav({
  activeSection,
  badges = {},
  onNavigate,
}: {
  activeSection: SectionKey;
  badges?: NavBadges;
  /** Called after a section link is clicked (used to close the mobile menu). */
  onNavigate?: () => void;
}) {
  function renderGroup(title: string, keys: SectionKey[]) {
    return (
      <div className="space-y-1">
        <p className="px-3 pb-1 font-mono text-[10px] uppercase tracking-widest text-foreground/35">
          {title}
        </p>
        <ul className="space-y-0.5">
          {keys.map((key) => {
            const section = SECTIONS[key];
            const Icon = section.icon;
            const active = activeSection === key;
            const badge = badges[key];
            const itemClass = cn(
              "group flex w-full items-center gap-3 border-l-2 px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-volt",
              active
                ? "border-volt bg-volt/10 text-foreground"
                : "border-transparent text-foreground/55 hover:bg-foreground/5 hover:text-foreground",
            );
            const content = (
              <>
                <Icon className={cn("size-4 shrink-0", active && "text-volt")} />
                <span className="flex-1 truncate font-mono text-xs uppercase">{section.label}</span>
                {!section.implemented && (
                  <span className="font-mono text-[9px] uppercase text-foreground/35">Soon</span>
                )}
                {badge && badge.count > 0 && (
                  <span
                    className={cn(
                      "min-w-5 px-1.5 py-0.5 text-center font-mono text-[10px] leading-none tabular-nums",
                      badge.tone === "alert"
                        ? "bg-amber-spark text-background"
                        : "bg-cyan-jolt/20 text-cyan-jolt",
                    )}
                    aria-label={`${badge.count} ${badge.tone === "alert" ? "pending" : "live"}`}
                  >
                    {badge.count > 99 ? "99+" : badge.count}
                  </span>
                )}
              </>
            );
            return (
              <li key={key}>
                {section.implemented ? (
                  <Link
                    to="/admin"
                    search={sectionSearch(key)}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={itemClass}
                  >
                    {content}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className={cn(itemClass, "cursor-not-allowed opacity-50")}
                  >
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <nav aria-label="Mission Control sections" className="flex flex-col gap-6 py-4">
      {renderGroup("Platform", PLATFORM_SECTIONS)}
      {renderGroup("Operations", OPERATIONS_SECTIONS)}
    </nav>
  );
}
