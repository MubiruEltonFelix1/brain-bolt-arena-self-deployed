import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { ArenaListItem } from "@/lib/arena";
import { collectionItems, cover } from "@/lib/arena-discovery";
import { QuizGrid } from "./Discovery";

export function Collection({
  title,
  items,
  bests,
  saved = false,
}: {
  title: string;
  items: ArenaListItem[];
  bests: Map<string, number>;
  saved?: boolean;
}) {
  const [difficulty, setDifficulty] = useState("");
  const [order, setOrder] = useState("");
  const list = collectionItems(items, difficulty, order);
  const control = "rounded-lg bg-card border border-border p-2 min-h-11 text-sm";
  return (
    <section className="space-y-6">
      <div className="relative isolate rounded-2xl overflow-hidden p-6 sm:p-10 bg-card text-white">
        <img
          alt=""
          src={saved ? "/arena/photos/books.webp" : cover(title, title)}
          className="absolute inset-0 size-full object-cover -z-20"
        />
        <div className="absolute inset-0 bg-linear-to-r from-black/95 to-black/40 -z-10" />
        <Link to="/arena" search={{}} className="text-volt font-semibold">
          ← Discover
        </Link>
        <h2 className="font-display uppercase italic text-4xl sm:text-6xl mt-6 break-words">
          {title}
        </h2>
        <p className="mt-2">
          {items.length} {items.length === 1 ? "quiz" : "quizzes"}
          {saved ? " · Saved in this browser" : ""}
        </p>
      </div>
      {items.length > 0 ? (
        <>
          <div className="flex gap-3 flex-wrap">
            <select
              aria-label="Difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className={control}
            >
              <option value="">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select
              aria-label="Sort quizzes"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
              className={control}
            >
              <option value="">{saved ? "Recently saved" : "Default order"}</option>
              <option value="popular">Most played</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>
          {list.length ? (
            <QuizGrid items={list} personalBests={bests} />
          ) : (
            <button className="text-volt" onClick={() => setDifficulty("")}>
              No matches. Clear difficulty filter
            </button>
          )}
        </>
      ) : (
        <p>
          {saved
            ? "Use the bookmark on a quiz to save it here."
            : "This topic has no available quizzes."}
        </p>
      )}
    </section>
  );
}
