import { useQuery } from "@tanstack/react-query";
import { playBaraka } from "@/lib/api/baraka.functions";
import { premierFeature } from "@/lib/spotlight-picks";
import { useBarakaTotal } from "@/hooks/use-baraka-total";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { ArenaListItem } from "@/lib/arena";
import { cover } from "@/lib/arena-discovery";
import { feature, poster } from "@/lib/baraka";
import { SaveQuiz } from "./Bookmarks";

export function Spotlight({
  items: quizzes,
  bests,
}: {
  items: ArenaListItem[];
  bests: Map<string, number>;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const touch = useRef<number | null>(null);
  const total = useBarakaTotal();
  const rewind = useQuery({
    queryKey: ["rewind", "published-count"],
    queryFn: async () => (await playBaraka({ data: { action: "board", rewind: true } })).total,
    staleTime: 30000,
    retry: false,
  }).data;
  const items = [
    premierFeature,
    ...(rewind
      ? [
          {
            id: "rewind",
            title: "2026 Rewind: Were you even online?",
            arena_category: "Year in review",
            difficulty: "Timed challenge",
            question_count: rewind,
          },
        ]
      : []),
    { ...feature, question_count: total },
    ...quizzes.slice(0, 6),
  ];
  const count = items.length;
  const current = index < count ? index : 0;
  const item = items[current];
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (count < 2 || paused || hover) return;
    const id = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count);
    }, 6500);
    return () => clearInterval(id);
  }, [count, paused, hover]);
  if (!item) return null;
  function select(next: number) {
    setPaused(true);
    setIndex((next + count) % count);
  }
  const control =
    "grid place-items-center size-11 rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-volt";
  return (
    <section
      aria-label="Featured quizzes"
      aria-roledescription="carousel"
      className="relative overflow-hidden rounded-3xl bg-[#071423] border border-white/10 text-white"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) setPaused(true);
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
        if (Math.abs(dx) > 55) select(current + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <img
        key={item.id}
        className="absolute right-0 top-0 w-full h-[57%] md:w-[65%] md:h-full object-cover motion-safe:animate-fade-in"
        style={item.id === "baraka" ? { objectPosition: "center 24%" } : undefined}
        src={
          item.id === "premier-league"
            ? "/premier.jpg"
            : item.id === "rewind"
              ? "/arena/editorial/rewind.webp"
              : item.id === "baraka"
                ? poster
                : cover(item.id, item.title, item.arena_category ?? "")
        }
        alt=""
      />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,#071423_45%,transparent_86%)] md:bg-[linear-gradient(90deg,#071423_37%,transparent_90%),linear-gradient(0deg,#071423,transparent_25%)]" />
      <div className="absolute right-2 top-2 size-14 z-10">
        {item.id !== "premier-league" && item.id !== "baraka" && item.id !== "rewind" && (
          <SaveQuiz id={item.id} title={item.title} />
        )}
      </div>
      <Link
        {...(item.id === "premier-league"
          ? { to: "/premier-league" as const }
          : item.id === "rewind"
            ? { to: "/rewind" as const }
            : item.id === "baraka"
              ? { to: "/baraka" as const }
              : { to: "/arena/$quizId" as const, params: { quizId: item.id } })}
        className="relative flex flex-col justify-end min-h-[370px] pt-36 md:pt-10 md:min-h-[270px] px-5 md:px-9 pb-4 focus-visible:outline-inset focus-visible:outline-volt"
      >
        <div className="md:w-[55%]" aria-live={paused ? "polite" : "off"}>
          <p className="text-xs font-bold uppercase tracking-widest text-volt">
            Featured · {item.arena_category ?? "Arena"}
          </p>
          <h2 className="my-3 font-display uppercase italic text-2xl sm:text-4xl lg:text-5xl leading-tight break-words line-clamp-4 min-h-[3.75em]">
            {item.title}
          </h2>
          <p className="text-sm text-white/80">
            {item.question_count} {item.question_count === 1 ? "question" : "questions"}{" "}
            {item.difficulty && " · " + item.difficulty}
            {bests.has(item.id) && " · Best " + bests.get(item.id)?.toLocaleString()}
          </p>
          <span className="mt-5 rounded-xl px-5 min-h-11 inline-flex gap-2 items-center bg-volt text-black font-bold">
            <Play size={16} fill="currentColor" />
            Play quiz
          </span>
        </div>
      </Link>
      {count > 1 && (
        <div className="relative flex justify-between items-center gap-1 px-3 md:px-8 pb-3">
          <div className="flex">
            {items.map((q, i) => (
              <button
                key={q.id}
                aria-label={"Show " + q.title}
                aria-current={i === current}
                onClick={() => select(i)}
                className="group w-3 min-[350px]:w-4 min-[400px]:w-5 sm:w-7 h-11 grid place-items-center"
              >
                <span className="rounded-full size-2 bg-white/35 group-aria-current:bg-volt group-aria-current:w-3" />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <button
              className={control}
              aria-label="Previous quiz"
              onClick={() => select(current - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className={control}
              aria-label={paused ? "Play slideshow" : "Pause slideshow"}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button className={control} aria-label="Next quiz" onClick={() => select(current + 1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
