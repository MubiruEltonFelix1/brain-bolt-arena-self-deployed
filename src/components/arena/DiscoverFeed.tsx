import { spotlightPicks } from "@/lib/spotlight-picks";
import { Link } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { ArrowUpRight, Bot, Check, ChevronDown, SlidersHorizontal, Zap } from "lucide-react";
import { estimatedMinutes, type ArenaListItem } from "@/lib/arena";
import { cover, groupTopics, topicKey } from "@/lib/arena-discovery";
import { SaveQuiz, useBookmarks } from "./Bookmarks";
import { DailyBolt } from "./DailyBolt";
import { suggested } from "@/lib/arena-hub";
import { toast } from "sonner";

type ListProps = { items: ArenaListItem[]; bests: Map<string, number> };

export function DiscoverList({
  items,
  bests,
  title,
  ranked = false,
  pinned = false,
}: ListProps & { title?: string; ranked?: boolean; pinned?: boolean }) {
  const [expanded, expand] = useState(false);
  if (!items.length && !pinned) return null;
  const limit = pinned ? 5 - spotlightPicks.length : 5;
  const visible = expanded || !title ? items : items.slice(0, limit);
  let previous: string | undefined;
  return (
    <section className="space-y-3">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl sm:text-2xl tracking-tight font-bold">{title}</h2>
          {items.length > limit && (
            <button
              className="min-h-11 text-volt text-sm font-bold"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded
                ? "Show less"
                : "View all (" + (items.length + (pinned ? spotlightPicks.length : 0)) + ") →"}
            </button>
          )}
        </div>
      )}
      <div className="grid gap-2 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
        {pinned &&
          spotlightPicks.map((p) => (
            <Link
              key={p.to}
              to={p.to}
              className="group min-w-0 max-md:flex max-md:items-center max-md:gap-3 max-md:bg-white/[.055] rounded-xl overflow-hidden focus-visible:outline-volt"
            >
              <div className="relative overflow-hidden rounded-xl max-md:w-[5.25rem] max-md:shrink-0 max-md:self-stretch max-md:min-h-20 md:aspect-[1.65] md:mb-3">
                <img
                  src={p.image}
                  alt=""
                  className="absolute size-full object-cover object-[60%_35%] motion-safe:transition-transform group-hover:scale-105"
                />
                <span className="hidden md:block absolute top-2 left-2 text-xs font-bold bg-volt text-black px-2 py-1 rounded-md">
                  Spotlight
                </span>
              </div>
              <div className="max-md:py-2 max-md:pr-3">
                <h3 className="font-bold text-sm md:text-base leading-tight group-hover:text-volt">
                  {p.title}
                </h3>
                <p className="text-xs text-foreground/70 mt-1">
                  <span className="md:hidden text-volt">Spotlight · </span>
                  {p.category} · Timed challenge
                </p>
              </div>
            </Link>
          ))}
        {visible.map((q, i) => {
          const image = cover(q.id, q.title, q.arena_category ?? "", previous);
          previous = image;
          const best = bests.get(q.id);
          return (
            <article
              key={q.id}
              className="relative isolate group min-w-0 max-md:bg-white/[.055] max-md:rounded-xl max-md:grid max-md:grid-cols-[5.25rem_minmax(0,1fr)] max-md:gap-x-3 max-md:pr-12 max-md:content-center"
            >
              <div className="relative overflow-hidden rounded-xl max-md:row-span-3 max-md:min-h-20 md:aspect-[1.65] md:mb-3">
                <img
                  src={image}
                  alt=""
                  loading="lazy"
                  className="absolute size-full object-cover motion-safe:transition-transform group-hover:scale-105"
                />
                {ranked && (
                  <span className="absolute top-1 left-1 md:top-2 md:left-2 rounded-md bg-volt text-black font-black italic text-sm md:text-lg px-2">
                    {i + 1}
                  </span>
                )}
                <span className="absolute bottom-1 right-1 md:bottom-2 md:right-2 text-white text-xs font-bold rounded-md px-2 py-1 bg-black/80">
                  {q.question_count} Qs
                </span>
              </div>
              <h3 className="self-end font-bold text-sm md:text-base leading-tight max-md:pt-2">
                <Link
                  to="/arena/$quizId"
                  params={{ quizId: q.id }}
                  className="hover:text-volt after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-volt"
                  aria-label={"Play Bolt: " + q.title}
                >
                  <span className="line-clamp-2 break-words">{q.title}</span>
                </Link>
              </h3>
              <p className="text-xs text-foreground/70 my-1">
                {[
                  q.arena_category,
                  estimatedMinutes(q) + " min",
                  ranked
                    ? q.trend_score + (q.trend_score === 1 ? " run" : " runs") + " in 14d"
                    : q.difficulty,
                  best != null ? "Best " + best.toLocaleString() : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="text-xs text-foreground/60 max-md:pb-2 break-words">
                {q.creator_name && (
                  <Link
                    className="relative text-cyan-200 hover:underline"
                    to="/arena"
                    search={{ creator: q.id }}
                  >
                    {q.creator_name}
                  </Link>
                )}
                <span className={ranked && q.creator_name ? "hidden md:inline" : ""}>
                  {q.creator_name && " · "}
                  {q.play_count.toLocaleString()} plays
                </span>
                {ranked && q.difficulty ? " · " + q.difficulty : ""}
              </div>
              <div className="absolute right-0 top-1/2 -translate-y-1/2 md:top-0 md:translate-y-0 size-14">
                <SaveQuiz id={q.id} title={q.title} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function DiscoverFeed({
  items,
  bests,
  owner,
  trending,
  rows,
  slides,
  openFilters,
}: ListProps & {
  owner?: string;
  trending: ArenaListItem[];
  rows: { name: string; items: ArenaListItem[] }[];
  slides: ArenaListItem[];
  openFilters: () => void;
}) {
  const [topic, setTopic] = useState("");
  const [daily, toggle] = useState(false);
  const [selection, select] = useState("");
  const bar = useRef<HTMLDivElement>(null);
  const groups = groupTopics(items).sort((a, b) => b.items.length - a.items.length);
  const current = groups.find((g) => g.label === topic);
  const { controls, picks } = usePersonalize({ items, bests, owner: owner ?? "guest" });
  const popular = trending.length
    ? trending
    : [...items].sort((a, b) => b.play_count - a.play_count);
  const excluded = new Set([...popular.slice(0, 5), ...slides.slice(0, 6)].map((q) => q.id));
  const freshPicks = picks.filter((q) => !excluded.has(q.id));
  const suggestions = freshPicks.length ? freshPicks : picks;
  const recommended = suggestions.length
    ? suggestions
    : items.filter(
        (q) =>
          !excluded.has(q.id) &&
          !bests.has(q.id) &&
          !rows[0]?.items.slice(0, 5).some((item) => item.id === q.id),
      );
  const active = rows.find((s) => s.name === selection) ?? rows[0];
  const chip =
    "shrink-0 rounded-full bg-white/[.07] px-4 min-h-10 text-sm font-semibold hover:bg-white/15 aria-pressed:bg-volt aria-pressed:text-black";
  function choose(label: string) {
    setTopic(label);
    if (bar.current && bar.current.getBoundingClientRect().top <= 63)
      bar.current.scrollIntoView({ block: "start" });
  }
  const banner =
    "rounded-2xl p-4 sm:p-6 flex max-sm:flex-col items-start sm:items-center gap-2 sm:gap-4 text-left font-bold text-base sm:text-xl hover:brightness-125";
  return (
    <>
      <div
        ref={bar}
        className="sticky top-[61px] scroll-mt-[61px] z-30 flex items-center gap-2 py-2 bg-background/95 backdrop-blur-md"
      >
        <div
          className="flex gap-2 flex-1 overflow-x-auto [scrollbar-width:none]"
          aria-label="Quiz topics"
        >
          {["", ...groups.slice(0, 9).map((g) => g.label)].map((t) => (
            <button key={t} className={chip} aria-pressed={t === topic} onClick={() => choose(t)}>
              {t || "All"}
            </button>
          ))}
        </div>
        <label className="relative flex items-center text-sm font-bold min-h-10 px-2 focus-within:ring-2 focus-within:ring-volt">
          More <ChevronDown size={16} />
          <select
            aria-label="All topics"
            value={topic}
            onChange={(e) => choose(e.target.value)}
            className="absolute inset-0 opacity-0 w-full cursor-pointer"
          >
            <option value="">All quizzes</option>
            {groups.map((g) => (
              <option key={g.label} value={g.label}>
                {g.label} ({g.items.length})
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={openFilters}
          aria-label="Filters"
          className="flex items-center gap-2 text-sm font-bold p-2 min-h-10"
        >
          <SlidersHorizontal size={17} />
          <span className="hidden sm:inline">Filters</span>
        </button>
      </div>
      {current ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">{current.label}</h2>
            <Link
              className="text-volt text-sm"
              to="/arena"
              search={{ topic: topicKey(current.label) }}
            >
              Sort & filter →
            </Link>
          </div>
          <DiscoverList items={current.items} bests={bests} />
        </section>
      ) : (
        <>
          <DiscoverList
            key={trending.length ? "trending" : "popular"}
            items={popular}
            title="Trending now"
            pinned
            ranked={!!trending.length}
            bests={bests}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-5 pt-2">
            <button
              className={banner + " bg-linear-to-r from-[#293b14] to-[#14231c] text-volt"}
              aria-expanded={daily}
              onClick={() => toggle(!daily)}
            >
              <Zap className="sm:size-9" />
              <span>
                Daily Bolt
                <span className="block text-xs sm:text-sm font-normal text-white/80 mt-1">
                  Today’s quiz & goals
                </span>
              </span>
              <ChevronDown className={"hidden sm:block ml-auto " + (daily ? "rotate-180" : "")} />
            </button>
            <Link
              className={banner + " bg-linear-to-r from-[#39265f] to-[#1e1a36] text-[#d3baff]"}
              to="/arena"
              search={{ tab: "ai" }}
            >
              <Bot className="sm:size-9" />
              <span>
                Humans vs AI
                <span className="block text-xs sm:text-sm font-normal text-white/80 mt-1">
                  Beat the machine
                </span>
              </span>
              <ArrowUpRight className="hidden sm:block ml-auto" />
            </Link>
          </div>
          {daily && <DailyBolt items={items} owner={owner} />}
          <DiscoverList
            title={suggestions.length ? "Picked for you" : "Explore next"}
            items={recommended.slice(0, 10)}
            bests={bests}
          />
          {controls}
          {active && (
            <section className="space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Quiz sections">
                {rows.map((s) => (
                  <button
                    key={s.name}
                    className={chip}
                    aria-pressed={active.name === s.name}
                    onClick={() => select(s.name)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
              <DiscoverList
                key={active.name}
                title={active.name}
                items={active.items}
                bests={bests}
              />
            </section>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-x-6 text-sm font-bold text-volt">
        <Link to="/arena" search={{ tab: "collections" }} className="py-3">
          Browse collections →
        </Link>
        <Link to="/arena" search={{ tab: "creators" }} className="py-3">
          Browse creators →
        </Link>
        <button className="py-3" onClick={openFilters}>
          Browse all quizzes →
        </button>
      </div>
    </>
  );
}

function usePersonalize({
  owner,
  items,
  bests,
}: {
  owner: string;
  items: ArenaListItem[];
  bests: Map<string, number>;
}) {
  const key = "brainbolt:topics:" + owner;
  const { ids } = useBookmarks();
  const [chosen, set] = useState<string[]>([]);
  useEffect(() => {
    try {
      const a = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(a)) set(a.filter((v) => typeof v === "string"));
    } catch {
      set([]);
    }
  }, [key]);
  const picks = suggested(items, chosen, ids, bests);
  const topics = [
    ...new Set(items.map((q) => q.arena_category).filter((t): t is string => !!t)),
  ].sort();
  const controls = topics.length ? (
    <details className="rounded-2xl bg-white/5 px-4">
      <summary className="cursor-pointer flex gap-3 items-center min-h-14 text-sm font-bold">
        <SlidersHorizontal className="text-volt" size={18} /> Personalise your feed{" "}
        <span className="ml-auto text-volt">
          {chosen.length ? chosen.length + " selected" : "Choose topics"}
        </span>
      </summary>
      <p className="text-sm text-foreground/70">
        Pick topics to discover more quizzes alongside your saved interests. Choices stay in this
        browser.
      </p>
      <div className="flex flex-wrap gap-2 py-4">
        {topics.map((t) => (
          <button
            key={t}
            aria-pressed={chosen.includes(t)}
            onClick={() => {
              const next = chosen.includes(t) ? chosen.filter((v) => v !== t) : [...chosen, t];
              set(next);
              try {
                localStorage.setItem(key, JSON.stringify(next));
              } catch {
                toast.error("Couldn’t save these topics in this browser.");
              }
            }}
            className="flex items-center gap-1 rounded-full px-3 min-h-11 bg-white/10 aria-pressed:bg-volt aria-pressed:text-black font-bold text-sm"
          >
            {chosen.includes(t) && <Check size={15} />}
            {t}
          </button>
        ))}
      </div>
    </details>
  ) : null;
  return { controls, picks };
}
