import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowUpRight, Play } from "lucide-react";
import type { ArenaListItem } from "@/lib/arena";
import { SaveQuiz } from "./Bookmarks";
import { cover, topicKey } from "@/lib/arena-discovery";

const tints = ["#703cf3", "#008681", "#c34221", "#224cc6", "#b52768", "#007199", "#8a5300"];

export function Topics({
  categories,
}: {
  categories: { label: string; items: ArenaListItem[] }[];
}) {
  if (!categories.length) return null;
  return (
    <section aria-label="Browse by category" className="space-y-3">
      <h2 className="text-xl font-bold">Explore topics</h2>
      <div className="flex overflow-x-auto gap-3 pb-2 snap-x">
        {categories.map(({ label: category, items }, i) => (
          <Link
            key={category}
            to="/arena"
            search={{ topic: topicKey(category) }}
            className="group relative isolate overflow-hidden rounded-2xl text-left shrink-0 w-36 sm:w-44 h-28 sm:h-36 snap-start p-4 flex items-end text-white focus-visible:outline-volt focus-visible:-outline-offset-4"
            style={{ backgroundColor: tints[i % tints.length] }}
          >
            <img
              src={cover(category, category)}
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-20 size-full object-cover mix-blend-luminosity opacity-75 motion-safe:transition-transform group-hover:scale-110"
            />
            <span className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/10 to-transparent" />
            <ArrowUpRight
              aria-hidden
              className="absolute right-3 top-3 size-5 rounded-full bg-black/40"
            />
            <span className="font-bold leading-tight line-clamp-2 break-words">
              {category} · {items.length}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function QuizGrid({
  items,
  personalBests,
  title,
  spotlight = false,
}: {
  items: ArenaListItem[];
  personalBests: Map<string, number>;
  title?: string;
  spotlight?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const limit = spotlight ? 3 : 4;
  const visible = expanded || !title ? items : items.slice(0, limit);
  const images = visible.reduce<string[]>((list, item) => {
    list.push(cover(item.id, item.title, item.arena_category ?? "", list.at(-1)));
    return list;
  }, []);
  return (
    <section className="space-y-4">
      {title && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{title}</h2>
          {items.length > limit && (
            <button
              className="min-h-10 text-volt text-sm font-semibold"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show less" : "See all (" + items.length + ")"}
            </button>
          )}
        </div>
      )}
      <div
        className={
          spotlight
            ? "grid gap-4 " +
              (visible.length > 1 && !expanded
                ? "max-md:grid-flow-col max-md:auto-cols-[87%] max-md:overflow-x-auto max-md:snap-x max-md:pb-2 "
                : "") +
              (visible.length === 1
                ? ""
                : visible.length === 2
                  ? "sm:grid-cols-2"
                  : "md:grid-cols-3")
            : "grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4"
        }
      >
        {visible.map((item, i) => {
          const best = personalBests.get(item.id);
          return (
            <div key={item.id} className="relative min-w-0 snap-start">
              <Link
                to="/arena/$quizId"
                params={{ quizId: item.id }}
                className="group block min-w-0 rounded-2xl focus-visible:outline-volt"
                aria-label={"Play Bolt: " + item.title}
              >
                <article
                  className={
                    spotlight
                      ? "relative flex flex-col overflow-hidden rounded-2xl bg-white/5 text-white pb-4"
                      : "space-y-2"
                  }
                >
                  <div
                    className={
                      spotlight
                        ? "relative overflow-hidden aspect-video"
                        : "relative overflow-hidden rounded-xl aspect-video"
                    }
                  >
                    <img
                      src={images[i]}
                      alt=""
                      loading={spotlight && i < 3 ? "eager" : "lazy"}
                      className="size-full object-cover motion-safe:transition-transform duration-300 group-hover:scale-105"
                    />
                    {spotlight ? (
                      <div className="absolute inset-0 pointer-events-none ring-1 ring-inset ring-white/10" />
                    ) : (
                      <span className="absolute bottom-2 right-2 bg-black/80 rounded-md px-2 py-1 text-xs text-white">
                        {item.question_count} Qs
                      </span>
                    )}
                  </div>
                  {spotlight && (
                    <span className="absolute top-4 right-4 bg-volt text-black p-3 rounded-full">
                      <Play className="size-4" fill="currentColor" />
                    </span>
                  )}
                  {spotlight && (
                    <span className="text-xs font-bold text-volt mt-3 mx-4 truncate">
                      {item.arena_category || "BrainBolt"} · {item.question_count} questions
                    </span>
                  )}
                  <h3
                    className={
                      "line-clamp-2 break-words leading-tight group-hover:text-volt " +
                      (spotlight ? "mx-4 font-display text-2xl italic uppercase" : "font-bold")
                    }
                  >
                    {item.title}
                  </h3>
                  <p
                    className={
                      "text-xs capitalize " +
                      (spotlight ? "mx-4 mt-1 text-white/80" : "text-foreground/65")
                    }
                  >
                    {[
                      item.difficulty,
                      item.play_count.toLocaleString() + " plays",
                      best != null ? "Best " + best.toLocaleString() : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </article>
              </Link>
              {item.creator_name && (
                <Link
                  to="/arena"
                  search={{ creator: item.id }}
                  className="block truncate mt-2 text-xs text-cyan-200 hover:underline"
                >
                  By {item.creator_name}
                </Link>
              )}
              <SaveQuiz id={item.id} title={item.title} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
