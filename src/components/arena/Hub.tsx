import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Radio } from "lucide-react";
import { listPublicLeagues } from "@/lib/leagues/api";
import { cover } from "@/lib/arena-discovery";
import type { ArenaListItem } from "@/lib/arena";
import { collections } from "@/lib/arena-hub";
import { QuizGrid } from "./Discovery";

export function LiveNow() {
  const live = useQuery({
    queryKey: ["arena", "live-leagues"],
    queryFn: listPublicLeagues,
    refetchInterval: 30000,
  });
  const games = live.data?.filter((l) => l.is_live) ?? [];
  return (
    <section className="space-y-4">
      <h2 className="flex gap-2 items-center text-xl font-bold">
        <Radio className="text-rose-400" />
        Live leagues
      </h2>
      {live.isError ? (
        <button className="text-volt" onClick={() => void live.refetch()}>
          Couldn’t check live games. Retry
        </button>
      ) : live.isLoading ? (
        <p role="status">Checking public leagues…</p>
      ) : games.length === 0 ? (
        <p>
          No public league matches are live right now.{" "}
          <Link to="/arena" search={{ tab: "leagues" }} className="text-volt">
            Browse leagues
          </Link>
        </p>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {games.map((g) => (
            <Link
              key={g.id}
              to="/leagues/$id"
              params={{ id: g.id }}
              className="rounded-2xl p-5 border border-rose-400/40 bg-rose-500/10"
            >
              <span className="text-xs font-bold uppercase text-rose-300">Live now</span>
              <h3 className="mt-2 text-xl font-bold break-words">{g.name}</h3>
              <p className="mt-2 text-sm">{g.registered_count} registered · Open league →</p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
export function Shelves({ items }: { items: ArenaListItem[] }) {
  return (
    <section className="space-y-4">
      <h2 className="font-bold text-xl">Collections</h2>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {collections(items).map((c) => (
          <Link
            key={c.id}
            to="/arena"
            search={{ collection: c.id }}
            className="rounded-2xl overflow-hidden relative isolate flex flex-col justify-end aspect-[5/4] md:aspect-[4/5] p-3 sm:p-4 hover:ring-2 hover:ring-volt"
          >
            <img
              alt=""
              loading="lazy"
              src={"/arena/photos/" + c.art + ".webp"}
              className="absolute inset-0 size-full object-cover -z-20"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black via-black/40 to-transparent -z-10" />
            <h3 className="font-display italic uppercase leading-tight text-lg sm:text-2xl">
              {c.name}
            </h3>
            <span className="text-xs font-bold text-volt">{c.items.length} quizzes →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
type Profile = { id: string; name: string; items: ArenaListItem[] };
export function Creators({
  profiles,
  selected,
  bests,
}: {
  profiles: Profile[];
  selected?: string;
  bests: Map<string, number>;
}) {
  const profile = profiles.find((p) => p.id === selected || p.items.some((q) => q.id === selected));
  if (selected && !profile)
    return (
      <Link className="text-volt" to="/arena" search={{ tab: "creators" }}>
        Profile unavailable. Browse creators →
      </Link>
    );
  return (
    <section className="space-y-5">
      {profile ? (
        <Link to="/arena" search={{ tab: "creators" }} className="text-volt">
          ← All creators
        </Link>
      ) : (
        <h2 className="font-bold text-2xl">Arena creators</h2>
      )}
      <div className={profile ? "" : "grid md:grid-cols-2 gap-4"}>
        {(profile ? [profile] : profiles).map((p) => {
          const top = [...p.items].sort((a, b) => b.play_count - a.play_count)[0];
          return (
            <Link
              key={p.id}
              to="/arena"
              search={{ creator: p.id }}
              className="relative isolate overflow-hidden rounded-3xl p-6 flex flex-col items-start gap-3"
            >
              <img
                alt=""
                src={cover(top.id, top.title)}
                className="absolute inset-0 size-full object-cover -z-20"
              />
              <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#041129] via-[#041129]/90 to-black/50" />
              <span className="rounded-full bg-volt text-black font-black text-xl size-12 grid place-items-center">
                {p.name.slice(0, 1).toUpperCase()}
              </span>
              <h3 className="font-display text-3xl uppercase italic break-words max-w-full">
                {p.name}
              </h3>
              <p>
                {p.items.length} quizzes ·{" "}
                {p.items.reduce((n, q) => n + q.play_count, 0).toLocaleString()} plays
              </p>
              <p className="text-sm text-cyan-200">
                {[...new Set(p.items.map((q) => q.arena_category).filter(Boolean))]
                  .slice(0, 4)
                  .join(" · ")}
              </p>
              {!profile && <span className="text-volt font-bold">View profile →</span>}
            </Link>
          );
        })}
      </div>
      {profile && (
        <QuizGrid
          items={[...profile.items].sort((a, b) => b.play_count - a.play_count)}
          personalBests={bests}
        />
      )}
    </section>
  );
}
