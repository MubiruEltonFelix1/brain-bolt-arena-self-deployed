import { DailyBolt } from "@/components/arena/DailyBolt";
import { Spotlight } from "@/components/arena/Spotlight";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { SiteNav } from "@/components/site-nav";
import { useQuery } from "@tanstack/react-query";
import { toastError } from "@/lib/errors";
import { useAuthUser } from "@/hooks/use-auth-user";
import {
  fetchArenaSection,
  fetchArenaPlatformState,
  fetchPersonalBests,
  searchArenaQuizzes,
  fetchArenaList,
  type ArenaSearchFilters,
  type ArenaSearchResult,
  type ArenaSection,
} from "@/lib/arena";
import { ArenaEmptyState } from "@/components/arena/ArenaVisuals";
import { ARENA_LENGTH_FILTERS, LOADING, arenaSortLabel } from "@/lib/terminology";
import { z } from "zod";
import { Topics, QuizGrid } from "@/components/arena/Discovery";
import { Bookmarks, useBookmarks } from "@/components/arena/Bookmarks";
import { Collection } from "@/components/arena/Collection";
import { groupTopics, topicKey, uniqueRows, spotlightItems } from "@/lib/arena-discovery";
import { Search } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

export const Route = createFileRoute("/arena/")({
  validateSearch: (input: Record<string, unknown>): { topic?: string; tab?: "live" | "saved" } => {
    if (typeof input.topic === "string" && input.topic.trim())
      return { topic: topicKey(input.topic) };
    return input.tab === "live" || input.tab === "saved" ? { tab: input.tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Brain Bolt Arena — Test your knowledge. Beat your best." },
      {
        name: "description",
        content:
          "Solo quiz runs in the Brain Bolt Arena. Play featured challenges, build a streak, and chase your personal best.",
      },
      { property: "og:title", content: "Brain Bolt Arena — Test your knowledge. Beat your best." },
      {
        property: "og:description",
        content: "Solo quiz runs. Beat your personal best.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Arena,
});

/* ------------------------------------------------------------------ */
/* Join game form (live competitions)                                 */
/* ------------------------------------------------------------------ */

const joinGameSchema = z.object({
  code: z.string().regex(/^\d{4,6}$/, "Enter a valid Game PIN"),
});

type JoinGameValues = z.infer<typeof joinGameSchema>;

/* ------------------------------------------------------------------ */
/* Hero / shell                                                       */
/* ------------------------------------------------------------------ */

const tabStyle =
  "inline-flex items-center min-h-11 border-b-2 border-transparent hover:text-volt aria-[current=page]:border-volt aria-[current=page]:text-volt";
function Arena() {
  const { user } = useAuthUser();
  const owner = user?.id ?? "guest";
  const { topic, tab } = Route.useSearch();
  return (
    <Bookmarks key={owner} owner={owner}>
      <ArenaPage key={JSON.stringify([topic, tab])} />
    </Bookmarks>
  );
}
function ArenaPage() {
  const { user } = useAuthUser();
  const { topic, tab } = Route.useSearch();
  const discover = !topic && !tab;
  const { ids } = useBookmarks();
  const navigate = useNavigate();

  const platform = useQuery({
    queryKey: ["arena", "platform"],
    queryFn: () => fetchArenaPlatformState(),
    staleTime: 30_000,
  });

  const bests = useQuery({
    queryKey: ["arena", "personal-bests", user?.id ?? "anon"],
    queryFn: () =>
      user ? fetchPersonalBests(user.id) : Promise.resolve(new Map<string, number>()),
    enabled: !!user,
  });
  const personalBests = bests.data ?? new Map<string, number>();

  const sections = useArenaSections(user?.id ?? null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ArenaSearchFilters>({});

  const search = useQuery({
    queryKey: ["arena", "search", query, filters],
    queryFn: () => searchArenaQuizzes({ query, filters, limit: 24, offset: 0 }),
    enabled: searchOpen,
  });

  const all = sections.catalogue.data ?? [];
  const groups = groupTopics(all);
  const category = groups.find((group) => topicKey(group.label) === topic);
  const byId = new Map(all.map((item) => [item.id, item]));
  const saved = ids.flatMap((id) => byId.get(id) ?? []);
  const rows = uniqueRows([
    ["Featured quizzes", sections.featured.data ?? []],
    ["Trending now", sections.trending.data ?? []],
    ["Continue exploring", sections.continue_exploring.data ?? []],
    ["Beat your best", sections.your_best.data ?? []],
    ["New releases", sections.new.data ?? []],
    ["Quick Bolts", sections.quick_bolts.data ?? []],
    ["Hard mode", sections.hard_mode.data ?? []],
    ["More quizzes", all],
  ]);
  const slides = spotlightItems(sections.new.data ?? [],sections.featured.data ?? [],all);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />

      <main className="max-w-[1400px] mx-auto px-4 sm:px-8 pt-6 pb-24 space-y-8">
        <header className="flex flex-wrap items-center gap-4">
          <h1 className="font-display italic uppercase text-4xl mr-3">
            Arena<span className="text-volt">.</span>
          </h1>
          {discover && !searchOpen && (
            <button
              aria-label="Search Arena challenges"
              onClick={() => setSearchOpen(true)}
              className="flex flex-1 items-center gap-3 rounded-xl bg-card px-4 min-h-12 text-foreground/70 min-w-44 hover:text-volt"
            >
              <Search className="size-5" />
              Search quizzes
            </button>
          )}
        </header>
        <nav
          aria-label="Arena sections"
          className="flex overflow-x-auto whitespace-nowrap justify-between sm:justify-start gap-x-2 sm:gap-x-5 border-b border-border text-xs sm:text-sm font-semibold text-foreground/70"
        >
          {(
            [
              { name: "Discover", search: {}, active: !tab },
              { name: "Live Games", search: { tab: "live" }, active: tab === "live" },
            ] as const
          ).map((t) => (
            <Link
              key={t.name}
              to="/arena"
              search={t.search}
              aria-current={t.active ? "page" : undefined}
              className={tabStyle}
              onClick={() => {
                setSearchOpen(false);
                setFilters({});
                setQuery("");
              }}
            >
              {t.name}
            </Link>
          ))}
          <Link to="/bolt/$room" params={{room:"play"}} className={tabStyle+" text-volt"}>BrainBolt Play</Link>
          <Link to="/leagues" className={tabStyle}>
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
        {platform.data && !platform.data.arena_open && (
          <ClosedBanner message={platform.data.arena_closed_message} />
        )}
        {tab === "live" ? (
          <section className="bg-linear-to-br from-indigo-950 to-card p-5 sm:p-10 rounded-2xl space-y-4">
            <h2 className="text-3xl font-display uppercase italic">Join a live game</h2>
            <p>Enter the Game PIN from your host’s screen.</p>
            <LiveCompetitionsSection onJoinGame={handleJoinGame} />
          </section>
        ) : !discover ? (
          sections.catalogue.isLoading ? (
            <p role="status">{LOADING.loadingArena}</p>
          ) : sections.catalogue.isError ? (
            <button className="text-volt" onClick={() => void sections.catalogue.refetch()}>
              Couldn’t load quizzes. Retry
            </button>
          ) : (
            <Collection
              saved={tab === "saved"}
              title={tab === "saved" ? "Saved quizzes" : (category?.label ?? "Topic unavailable")}
              items={tab === "saved" ? saved : (category?.items ?? [])}
              bests={personalBests}
            />
          )
        ) : searchOpen ? (
          <SearchPanel
            query={query}
            setQuery={setQuery}
            filters={filters}
            setFilters={setFilters}
            result={search.data ?? null}
            loading={search.isLoading}
            retry={search.isError ? () => void search.refetch() : undefined}
            onClose={() => {
              setSearchOpen(false);
              setFilters({});
              setQuery("");
            }}
            personalBests={personalBests}
          />
        ) : (
          <>
            <Spotlight items={slides} bests={personalBests} />
            <DailyBolt items={all} owner={user?.id} />
            {sections.catalogue.isError ? (
              <button onClick={() => void sections.catalogue.refetch()} className="text-volt">
                Topics failed to load. Retry
              </button>
            ) : (
              <Topics categories={groups} />
            )}
            {rows.map((row) => (
              <QuizGrid
                key={row.name}
                title={row.name}
                items={row.items}
                personalBests={personalBests}
              />
            ))}
            {!rows.length &&
              !sections.catalogue.isError &&
              (sections.loading ? (
                <p role="status">{LOADING.loadingArena}</p>
              ) : (
                <ArenaEmptyState
                  title="The Arena is warming up"
                  body="Try the Training Arena for a solo run, or enter a Game PIN to join a hosted match."
                />
              ))}
          </>
        )}
      </main>
    </div>
  );

  function handleJoinGame(values: JoinGameValues) {
    const clean = values.code.replace(/\D/g, "");
    navigate({ to: `/join/${clean}` });
  }

  function useArenaSections(profileId: string | null) {
    const make = (section: ArenaSection) => () =>
      fetchArenaSection(section, profileId).catch((e) => {
        toastError(e, { context: `arena section ${section}`, fallback: "Couldn't load" });
        return [];
      });

    const featured = useQuery({
      queryKey: ["arena", "section", "featured"],
      enabled: discover,
      queryFn: make("featured"),
    });
    const trending = useQuery({
      queryKey: ["arena", "section", "trending"],
      enabled: discover,
      queryFn: make("trending"),
    });
    const fresh = useQuery({
      queryKey: ["arena", "section", "new"],
      enabled: discover,
      queryFn: make("new"),
    });
    const quick_bolts = useQuery({
      queryKey: ["arena", "section", "quick_bolts"],
      enabled: discover,
      queryFn: make("quick_bolts"),
    });
    const hard_mode = useQuery({
      queryKey: ["arena", "section", "hard_mode"],
      enabled: discover,
      queryFn: make("hard_mode"),
    });
    const continue_exploring = useQuery({
      queryKey: ["arena", "section", "continue_exploring", profileId],
      queryFn: make("continue_exploring"),
      enabled: discover && !!profileId,
    });
    const your_best = useQuery({
      queryKey: ["arena", "section", "your_best", profileId],
      queryFn: make("your_best"),
      enabled: discover && !!profileId,
    });

    const catalogue = useQuery({
      queryKey: ["arena", "catalogue"],
      queryFn: () => fetchArenaList(),
      enabled: tab !== "live",
      staleTime: 60000,
    });
    return {
      featured,
      trending,
      new: fresh,
      quick_bolts,
      hard_mode,
      continue_exploring,
      your_best,
      catalogue,
      loading: [
        catalogue,
        featured,
        trending,
        fresh,
        quick_bolts,
        hard_mode,
        continue_exploring,
        your_best,
      ].some((q) => q.isLoading),
    };
  }
}

/* ------------------------------------------------------------------ */
/* Live Competitions section                                          */
/* ------------------------------------------------------------------ */

function LiveCompetitionsSection({ onJoinGame }: { onJoinGame: (values: JoinGameValues) => void }) {
  const form = useForm<JoinGameValues>({
    resolver: zodResolver(joinGameSchema),
    defaultValues: { code: "" },
  });

  const onSubmit = (values: JoinGameValues) => {
    void onJoinGame(values);
  };

  return (
    <form
      aria-label="Join a hosted match"
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-wrap gap-2 items-center"
    >
      <input
        aria-label="Game PIN"
        id="arena-join-code"
        inputMode="numeric"
        maxLength={6}
        placeholder="Game PIN"
        {...form.register("code")}
        className="rounded-xl border border-border bg-card text-center w-28 min-h-12"
      />
      <button className="rounded-xl bg-volt text-background font-bold min-h-12 px-5">
        Join game
      </button>
      {form.formState.errors.code && (
        <p role="alert" className="text-sm text-pink-shock">
          {form.formState.errors.code.message}
        </p>
      )}
    </form>
  );
}

function ClosedBanner({ message }: { message: string }) {
  return (
    <div role="status" className="border-2 border-pink-shock/40 bg-pink-shock/10 p-4 space-y-1">
      <p className="font-mono text-[10px] uppercase tracking-widest text-pink-shock">
        Arena closed
      </p>
      <p className="text-foreground/80 text-sm">{message}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Search panel                                                       */
/* ------------------------------------------------------------------ */

function SearchPanel({
  retry,
  query,
  setQuery,
  filters,
  setFilters,
  result,
  loading,
  onClose,
  personalBests,
}: {
  query: string;
  setQuery: (v: string) => void;
  filters: ArenaSearchFilters;
  setFilters: (f: ArenaSearchFilters) => void;
  result: ArenaSearchResult[] | null;
  loading: boolean;
  retry?: () => void;
  onClose: () => void;
  personalBests: Map<string, number>;
}) {
  const total = result && result.length > 0 ? result[0].total_count : 0;
  const activeLength =
    ARENA_LENGTH_FILTERS.find((f) => f.max === filters.duration_max)?.value ?? "any";

  return (
    <div className="space-y-5 rounded-2xl bg-card p-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label htmlFor="arena-search-input" className="block flex-1 min-w-[200px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
            Find a challenge
          </span>
          <input
            autoFocus
            id="arena-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, description, category or tag"
            className="mt-1 w-full min-h-11 bg-background border-2 border-border px-4 py-3 font-mono text-sm focus:outline-none focus:border-volt placeholder:text-muted-foreground"
          />
        </label>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 px-5 border border-border font-mono text-xs uppercase text-foreground/70 hover:border-pink-shock hover:text-pink-shock focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
        >
          Close search
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <label className="block">
          <span className="font-mono text-[10px] uppercase text-foreground/60">Difficulty</span>
          <select
            value={filters.difficulty ?? ""}
            onChange={(e) =>
              setFilters({
                ...filters,
                difficulty: (e.target.value || undefined) as ArenaSearchFilters["difficulty"],
              })
            }
            className="mt-1 w-full min-h-11 bg-background border border-border px-3 py-2 font-mono text-xs uppercase"
          >
            <option value="">Any difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-foreground/60">Category</span>
          <input
            value={filters.category ?? ""}
            onChange={(e) => setFilters({ ...filters, category: e.target.value || undefined })}
            placeholder="Any category"
            className="mt-1 w-full min-h-11 bg-background border border-border px-3 py-2 font-mono text-xs"
          />
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-foreground/60">Sort by</span>
          <select
            value={filters.sort ?? "featured"}
            onChange={(e) =>
              setFilters({
                ...filters,
                sort: e.target.value as ArenaSearchFilters["sort"],
              })
            }
            className="mt-1 w-full min-h-11 bg-background border border-border px-3 py-2 font-mono text-xs uppercase"
          >
            <option value="featured">{arenaSortLabel("featured")}</option>
            <option value="most_played">{arenaSortLabel("most_played")}</option>
            <option value="newest">{arenaSortLabel("newest")}</option>
            <option value="trending">{arenaSortLabel("trending")}</option>
          </select>
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="font-mono text-[10px] uppercase text-foreground/60">Length</legend>
        <div className="flex flex-wrap gap-2">
          {ARENA_LENGTH_FILTERS.map((f) => {
            const active = activeLength === f.value;
            return (
              <button
                key={f.value}
                type="button"
                title={f.hint}
                aria-pressed={active}
                onClick={() => setFilters({ ...filters, duration_max: f.max })}
                className={`min-h-11 border px-3 font-mono text-xs uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt ${active ? "border-volt bg-volt/10 text-volt" : "border-border text-foreground/70 hover:border-volt hover:text-volt"}`}
              >
                {f.label}
                <span className="ml-2 text-foreground/40">{f.hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {retry ? (
        <button onClick={retry} className="text-volt">
          Search failed. Retry
        </button>
      ) : (
        <p
          className="font-mono text-[10px] uppercase tracking-widest text-foreground/50"
          role="status"
          aria-live="polite"
        >
          {loading
            ? LOADING.searching
            : result == null
              ? "Type to search"
              : result.length === 0
                ? `No matches for "${query}"`
                : `Showing ${result.length} of ${total} match${total === 1 ? "" : "es"}`}
        </p>
      )}

      {result && result.length > 0 && <QuizGrid items={result} personalBests={personalBests} />}

      {result && result.length === 0 && (
        <ArenaEmptyState
          title="No matches"
          body={
            query.trim() !== ""
              ? `Nothing matches "${query.trim()}". Try a different title, category or tag.`
              : "No challenges match these filters. Try widening the length or difficulty."
          }
        />
      )}
    </div>
  );
}
