import { type SectionKey, SECTIONS } from "./types";

/**
 * Placeholder for admin modules that are planned but not yet implemented.
 * No fake data, no fabricated metrics.
 *
 * The prop is `sectionKey`, not `key`: React strips `key` from props, which
 * made the previous version crash on render.
 */
export function PlaceholderSection({ sectionKey }: { sectionKey: SectionKey }) {
  const section = SECTIONS[sectionKey];
  const Icon = section.icon;
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center border border-border bg-card px-6 text-center">
      <Icon className="mb-5 size-10 text-foreground/20" />
      <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-foreground/40">
        Planned
      </p>
      <h2 className="mb-3 font-display text-3xl italic uppercase">{section.label}</h2>
      <p className="max-w-md text-sm leading-relaxed text-foreground/60">{section.description}</p>
      <p className="mt-6 font-mono text-[10px] uppercase text-foreground/40">
        Not yet implemented. No data is shown for this section.
      </p>
    </div>
  );
}
