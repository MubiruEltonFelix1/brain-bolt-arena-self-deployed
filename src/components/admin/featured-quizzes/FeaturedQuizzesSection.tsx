import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, MoreHorizontal, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import {
  adminArenaQuizPublish,
  adminArenaQuizUnpublish,
  adminArenaQuizFeature,
  adminArenaQuizUnfeature,
  adminArenaQuizArchive,
  adminArenaQuizRestore,
  adminArenaQuizHide,
  adminArenaQuizUnhide,
  adminArenaQuizUpdate,
  adminFeaturedQuizMetadataSet,
  adminFeaturedQuizMetadataGet,
} from "@/lib/api/arena-admin.functions";
import { logActionError } from "@/lib/errors";
import { difficultyLabel } from "@/lib/terminology";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminDialogs } from "../dialogs";
import { formatDate, formatDateTime, formatNumber, formatPercent, plural } from "../format";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Panel,
  Pill,
  RefreshButton,
  Segmented,
  StatCard,
  TableSkeleton,
  Toolbar,
  type Accent,
} from "../ui";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

type FeaturedQuizEntry = {
  id: string;
  title: string;
  description: string | null;
  difficulty: string | null;
  arena_publication_status: "draft" | "published" | "hidden" | "archived" | string;
  arena_admin_status: "visible" | "hidden" | string;
  arena_featured_rank: number | null;
  arena_category: string | null;
  tags: string | null;
  archived_at: string | null;
  creator_name: string | null;
  play_count: number;
  playable_question_count: number;
  avg_accuracy: number | null;
  last_played_at: string | null;
};

type SourceReference = { url: string; title: string; accessed_at: string };

type ArenaResult = { ok: boolean; error?: string | null };

type View = { kind: "list" } | { kind: "edit"; id: string } | { kind: "metadata"; id: string };

type StatusFilter = "all" | "pending_review" | "draft" | "published" | "hidden" | "archived";

/** admin_arena_quizzes returns at most this many rows per call. */
const RPC_LIMIT = 100;

const STATUS_ACCENT: Record<string, Accent> = {
  draft: "muted",
  pending_review: "amber-spark",
  published: "volt",
  hidden: "amber-spark",
  archived: "muted",
};

const ERROR_COPY: Record<string, string> = {
  unauthorized: "You are not authorized to do that.",
  not_found: "That quiz no longer exists.",
  quiz_archived: "Archived quizzes must be restored first.",
};

function errorMessage(code: string | null | undefined, fallback: string) {
  return (code && ERROR_COPY[code]) || fallback;
}

/* ------------------------------------------------------------------ */
/* Main section                                                       */
/* ------------------------------------------------------------------ */

export function FeaturedQuizzesSection() {
  const [entries, setEntries] = useState<FeaturedQuizEntry[]>([]);
  const [view, setView] = useState<View>({ kind: "list" });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadEntries = useCallback(async () => {
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "admin_arena_quizzes" as never,
        {
          p_status_filter: null,
          p_search: null,
          p_limit: RPC_LIMIT,
          p_offset: 0,
        } as never,
      );
      if (rpcError) throw rpcError;
      setEntries((data as unknown as FeaturedQuizEntry[] | null) ?? []);
      setError(null);
      setUpdatedAt(Date.now());
    } catch (err) {
      logActionError(err, "admin_arena_quizzes");
      setError("The quiz catalogue failed to load.");
    }
  }, []);

  useEffect(() => {
    void loadEntries().finally(() => setLoading(false));
  }, [loadEntries]);

  const refresh = async () => {
    setRefreshing(true);
    await loadEntries();
    setRefreshing(false);
  };

  const editing = view.kind !== "list" ? entries.find((e) => e.id === view.id) : undefined;

  if (view.kind === "edit" && editing) {
    return (
      <EditQuizView
        entry={editing}
        onBack={() => setView({ kind: "list" })}
        onSaved={() => void loadEntries()}
        onMetadata={() => setView({ kind: "metadata", id: editing.id })}
      />
    );
  }

  if (view.kind === "metadata" && editing) {
    return (
      <EditMetadataView
        entry={editing}
        onBack={() => setView({ kind: "list" })}
        onSaved={() => void loadEntries()}
      />
    );
  }

  return (
    <CatalogueList
      entries={entries}
      loading={loading}
      error={error}
      refreshing={refreshing}
      updatedAt={updatedAt}
      onRefresh={() => void refresh()}
      onReload={loadEntries}
      onEdit={(id) => setView({ kind: "edit", id })}
      onMetadata={(id) => setView({ kind: "metadata", id })}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Catalogue list                                                     */
/* ------------------------------------------------------------------ */

function CatalogueList({
  entries,
  loading,
  error,
  refreshing,
  updatedAt,
  onRefresh,
  onReload,
  onEdit,
  onMetadata,
}: {
  entries: FeaturedQuizEntry[];
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  updatedAt: number | null;
  onRefresh: () => void;
  onReload: () => Promise<void>;
  onEdit: (id: string) => void;
  onMetadata: (id: string) => void;
}) {
  const { confirm, prompt, dialogs } = useAdminDialogs();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [category, setCategory] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const categories = useMemo(
    () =>
      Array.from(new Set(entries.map((e) => e.arena_category).filter(Boolean) as string[])).sort(),
    [entries],
  );

  const counts = useMemo(() => {
    const c = { all: entries.length, pending_review: 0, draft: 0, published: 0, hidden: 0, archived: 0, featured: 0 };
    for (const e of entries) {
      const s = e.arena_publication_status as keyof typeof c;
      if (s in c && s !== "all" && s !== "featured") c[s] += 1;
      if (e.arena_featured_rank != null) c.featured += 1;
    }
    return c;
  }, [entries]);

  const term = search.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    const matchesSearch =
      !term ||
      e.title.toLowerCase().includes(term) ||
      (e.description ?? "").toLowerCase().includes(term) ||
      (e.arena_category ?? "").toLowerCase().includes(term) ||
      (e.tags ?? "").toLowerCase().includes(term);
    const matchesStatus = status === "all" || e.arena_publication_status === status;
    const matchesCategory = category === "all" || e.arena_category === category;
    return matchesSearch && matchesStatus && matchesCategory;
  });

  async function act(
    entry: FeaturedQuizEntry,
    label: string,
    call: () => Promise<ArenaResult>,
    success: string,
  ) {
    setBusyId(entry.id);
    try {
      const result = await call();
      if (!result.ok) {
        logActionError(result.error, `featured quizzes ${label}`);
        toast.error(errorMessage(result.error, `Could not ${label}.`));
        return;
      }
      toast.success(success);
      await onReload();
    } catch (err) {
      logActionError(err, `featured quizzes ${label}`);
      toast.error(`Could not ${label}.`);
    } finally {
      setBusyId(null);
    }
  }

  const togglePublish = (e: FeaturedQuizEntry) => {
    const published = e.arena_publication_status === "published";
    const fn = published ? adminArenaQuizUnpublish : adminArenaQuizPublish;
    return act(
      e,
      published ? "unpublish" : "publish",
      () => fn({ data: { p_quiz_id: e.id } }),
      published ? `Unpublished "${e.title}"` : `Published "${e.title}"`,
    );
  };

  const toggleFeature = async (e: FeaturedQuizEntry) => {
    if (e.arena_featured_rank != null) {
      return act(
        e,
        "unfeature",
        () => adminArenaQuizUnfeature({ data: { p_quiz_id: e.id } }),
        `Removed "${e.title}" from featured`,
      );
    }
    const nextRank =
      Math.max(0, ...entries.map((x) => x.arena_featured_rank ?? 0).filter(Number.isFinite)) + 1;
    const value = await prompt({
      title: "Feature this quiz",
      description: `"${e.title}" will appear in the featured row. Rank 1 is shown first.`,
      label: "Feature rank",
      inputType: "number",
      defaultValue: String(Math.min(nextRank, 1000)),
      min: 1,
      max: 1000,
      confirmLabel: "Feature",
      validate: (v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 1 && n <= 1000
          ? null
          : "Enter a whole number from 1 to 1000.";
      },
    });
    if (value == null) return;
    const rank = Number(value);
    return act(
      e,
      "feature",
      () => adminArenaQuizFeature({ data: { p_quiz_id: e.id, p_rank: rank } }),
      `Featured "${e.title}" at #${rank}`,
    );
  };

  const toggleHide = (e: FeaturedQuizEntry) => {
    const hidden = e.arena_admin_status === "hidden";
    const fn = hidden ? adminArenaQuizUnhide : adminArenaQuizHide;
    return act(
      e,
      hidden ? "unhide" : "hide",
      () => fn({ data: { p_quiz_id: e.id } }),
      hidden ? `"${e.title}" is visible again` : `Hid "${e.title}" from players`,
    );
  };

  const toggleArchive = async (e: FeaturedQuizEntry) => {
    const archived = e.archived_at != null;
    if (!archived) {
      const ok = await confirm({
        title: "Archive this quiz?",
        description: `"${e.title}" is removed from the Arena and its featured slot. You can restore it later.`,
        confirmLabel: "Archive",
        destructive: true,
      });
      if (!ok) return;
    }
    const fn = archived ? adminArenaQuizRestore : adminArenaQuizArchive;
    return act(
      e,
      archived ? "restore" : "archive",
      () => fn({ data: { p_quiz_id: e.id } }),
      archived ? `Restored "${e.title}"` : `Archived "${e.title}"`,
    );
  };

  return (
    <div className="space-y-6">
      {dialogs}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Quizzes" value={formatNumber(counts.all)} loading={loading} />
        <StatCard
          label="Published"
          value={formatNumber(counts.published)}
          accent="volt"
          loading={loading}
        />
        <StatCard
          label="Featured"
          value={formatNumber(counts.featured)}
          accent="amber-spark"
          icon={Star}
          loading={loading}
        />
        <StatCard
          label="Drafts"
          value={formatNumber(counts.draft)}
          accent="muted"
          loading={loading}
        />
      </div>

      <Toolbar>
        <Segmented
          ariaLabel="Filter by status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "pending_review", label: "In review", count: counts.pending_review },
            { value: "published", label: "Published", count: counts.published },
            { value: "draft", label: "Draft", count: counts.draft },
            { value: "hidden", label: "Hidden", count: counts.hidden },
            { value: "archived", label: "Archived", count: counts.archived },
          ]}
        />
        <RefreshButton onClick={onRefresh} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={onRefresh} />}

      <Panel flush>
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Search quizzes</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/40" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, description, category, tags"
              className="w-full border border-border bg-background py-2 pl-9 pr-3 font-mono text-sm focus:border-volt focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-foreground/50">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="border border-border bg-background px-3 py-2 font-mono text-xs focus:border-volt focus:outline-none"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <TableSkeleton rows={8} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={entries.length ? "No quizzes match these filters" : "No quizzes yet"}
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Quiz</th>
                <th>Category</th>
                <th>Status</th>
                <th className="text-right">Plays</th>
                <th className="text-right">Questions</th>
                <th className="text-right">Accuracy</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const published = e.arena_publication_status === "published";
                const featured = e.arena_featured_rank != null;
                const archived = e.archived_at != null;
                const hidden = e.arena_admin_status === "hidden";
                const busy = busyId === e.id;
                return (
                  <tr key={e.id} className={cn(busy && "opacity-60")}>
                    <td className="max-w-[340px]">
                      <p className="truncate font-sans text-sm text-foreground">{e.title}</p>
                      <p className="truncate text-[11px] text-foreground/45">
                        {[difficultyLabel(e.difficulty), e.creator_name && `by ${e.creator_name}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className="whitespace-nowrap text-foreground/60">
                      {e.arena_category || "—"}
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <Pill accent={STATUS_ACCENT[e.arena_publication_status] ?? "muted"}>
                          {e.arena_publication_status}
                        </Pill>
                        {featured && <Pill accent="amber-spark">#{e.arena_featured_rank}</Pill>}
                        {hidden && <Pill accent="pink-shock">Hidden</Pill>}
                        {archived && e.arena_publication_status !== "archived" && (
                          <Pill accent="muted">Archived</Pill>
                        )}
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{formatNumber(e.play_count)}</td>
                    <td className="text-right tabular-nums">
                      {formatNumber(e.playable_question_count)}
                    </td>
                    <td className="text-right tabular-nums text-foreground/70">
                      {formatPercent(e.avg_accuracy, 0)}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy || archived}
                          onClick={() => void togglePublish(e)}
                          className={cn(
                            "border px-2.5 py-1.5 text-[10px] uppercase disabled:opacity-40",
                            published
                              ? "border-border hover:border-pink-shock hover:text-pink-shock"
                              : "border-volt text-volt hover:bg-volt hover:text-background",
                          )}
                        >
                          {published ? "Unpublish" : e.arena_publication_status === "pending_review" ? "Approve" : "Publish"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || archived}
                          onClick={() => void toggleFeature(e)}
                          aria-label={featured ? "Unfeature" : "Feature"}
                          title={featured ? "Remove from featured" : "Feature"}
                          className={cn(
                            "border p-1.5 disabled:opacity-40",
                            featured
                              ? "border-amber-spark text-amber-spark"
                              : "border-border hover:border-amber-spark hover:text-amber-spark",
                          )}
                        >
                          <Star className={cn("size-3.5", featured && "fill-current")} />
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            disabled={busy}
                            aria-label="More actions"
                            className="border border-border p-1.5 hover:border-volt hover:text-volt disabled:opacity-40"
                          >
                            <MoreHorizontal className="size-3.5" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="rounded-none font-mono text-xs uppercase"
                          >
                            <DropdownMenuItem onSelect={() => onEdit(e.id)}>
                              Edit details
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onMetadata(e.id)}>
                              Sources & verification
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link
                                to="/quizzes/$id"
                                params={{ id: e.id }}
                                target="_blank"
                                rel="noopener"
                              >
                                Open in editor <ExternalLink className="ml-auto size-3" />
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              disabled={archived}
                              onSelect={() => void toggleHide(e)}
                            >
                              {hidden ? "Unhide from players" : "Hide from players"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => void toggleArchive(e)}
                              className={
                                archived ? undefined : "text-pink-shock focus:text-pink-shock"
                              }
                            >
                              {archived ? "Restore" : "Archive"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t border-border px-4 py-2 font-mono text-[10px] uppercase text-foreground/45">
          <span>
            {filtered.length} of {plural(entries.length, "quiz", "quizzes")} shown
          </span>
          {entries.length >= RPC_LIMIT && <span>Showing the {RPC_LIMIT} newest quizzes</span>}
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Edit quiz details                                                  */
/* ------------------------------------------------------------------ */

const updateQuizSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
  description: z.string().trim().min(1, "Description is required.").max(1000),
  category: z.string().trim().min(1, "Category is required.").max(80),
  difficulty: z.enum(["easy", "medium", "hard"]),
  timePerQuestion: z.number().int().min(5, "At least 5 seconds.").max(120, "At most 120 seconds."),
  estimatedMinutes: z.number().int().min(1).max(180).optional(),
});

type EditValues = {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  timePerQuestion: string;
  estimatedMinutes: string;
};

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-foreground/60 hover:text-volt"
    >
      <ArrowLeft className="size-3.5" /> Catalogue
    </button>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="font-mono text-[10px] uppercase text-foreground/60">{label}</span>
      {children}
      {error ? (
        <span className="block font-mono text-[11px] text-pink-shock">{error}</span>
      ) : hint ? (
        <span className="block text-[11px] text-foreground/45">{hint}</span>
      ) : null}
    </label>
  );
}

const inputClass =
  "w-full border border-border bg-background px-3 py-2 text-sm focus:border-volt focus:outline-none";

function EditQuizView({
  entry,
  onBack,
  onSaved,
  onMetadata,
}: {
  entry: FeaturedQuizEntry;
  onBack: () => void;
  onSaved: () => void;
  onMetadata: () => void;
}) {
  const [values, setValues] = useState<EditValues>({
    title: entry.title ?? "",
    description: entry.description ?? "",
    category: entry.arena_category ?? "",
    difficulty: entry.difficulty ?? "medium",
    timePerQuestion: "",
    estimatedMinutes: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof EditValues, string>>>({});
  const [timingLoaded, setTimingLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  // The catalogue RPC omits timing fields, and the update RPC overwrites them,
  // so load the current values before allowing a save.
  useEffect(() => {
    let active = true;
    supabase
      .from("quizzes")
      .select("time_per_question, estimated_duration_minutes")
      .eq("id", entry.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) logActionError(error, "featured quiz timing load");
        setValues((v) => ({
          ...v,
          timePerQuestion: data?.time_per_question != null ? String(data.time_per_question) : "20",
          estimatedMinutes:
            data?.estimated_duration_minutes != null ? String(data.estimated_duration_minutes) : "",
        }));
        setTimingLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [entry.id]);

  const set =
    (k: keyof EditValues) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues((v) => ({ ...v, [k]: e.target.value }));
      setErrors((er) => ({ ...er, [k]: undefined }));
    };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = updateQuizSchema.safeParse({
      ...values,
      timePerQuestion: Number(values.timePerQuestion),
      estimatedMinutes: values.estimatedMinutes.trim()
        ? Number(values.estimatedMinutes)
        : undefined,
    });
    if (!parsed.success) {
      const next: Partial<Record<keyof EditValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof EditValues;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const result = await adminArenaQuizUpdate({
        data: {
          p_quiz_id: entry.id,
          p_title: parsed.data.title,
          p_description: parsed.data.description,
          p_category: parsed.data.category,
          p_difficulty: parsed.data.difficulty,
          p_time_per_question: parsed.data.timePerQuestion,
          p_estimated_duration_minutes: parsed.data.estimatedMinutes,
        },
      });
      if (!result.ok) {
        logActionError(result.error, "featured quiz update");
        toast.error(errorMessage(result.error, "Could not save the quiz."));
        return;
      }
      toast.success("Quiz updated");
      onSaved();
      onBack();
    } catch (err) {
      logActionError(err, "featured quiz update");
      toast.error("Could not save the quiz.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <BackButton onClick={onBack} />
      <Panel eyebrow="Edit details" title={entry.title}>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Title" error={errors.title}>
              <input
                value={values.title}
                onChange={set("title")}
                className={inputClass}
                maxLength={200}
              />
            </Field>
            <Field label="Category" error={errors.category}>
              <input
                value={values.category}
                onChange={set("category")}
                className={inputClass}
                maxLength={80}
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="Description" error={errors.description}>
                <textarea
                  value={values.description}
                  onChange={set("description")}
                  rows={3}
                  maxLength={1000}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Difficulty" error={errors.difficulty}>
              <select value={values.difficulty} onChange={set("difficulty")} className={inputClass}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Seconds per question" error={errors.timePerQuestion} hint="5 to 120">
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={values.timePerQuestion}
                  onChange={set("timePerQuestion")}
                  disabled={!timingLoaded}
                  className={inputClass}
                />
              </Field>
              <Field label="Estimated minutes" error={errors.estimatedMinutes} hint="Optional">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={values.estimatedMinutes}
                  onChange={set("estimatedMinutes")}
                  disabled={!timingLoaded}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={onMetadata}
              className="font-mono text-[11px] uppercase text-foreground/60 hover:text-volt"
            >
              Sources & verification →
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onBack}
                className="border border-border px-4 py-2 font-mono text-xs uppercase hover:border-foreground/40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !timingLoaded}
                className="bg-volt px-5 py-2 font-display text-base uppercase italic text-background skew-cta disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Edit metadata (sources & verification)                             */
/* ------------------------------------------------------------------ */

const referenceSchema = z.array(
  z.object({
    url: z.string().url("Each reference needs a valid url."),
    title: z.string().trim().min(1, "Each reference needs a title.").max(200),
    accessed_at: z.string().optional(),
  }),
);

function EditMetadataView({
  entry,
  onBack,
  onSaved,
}: {
  entry: FeaturedQuizEntry;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refsText, setRefsText] = useState("[]");
  const [notes, setNotes] = useState("");
  const [verifiedThrough, setVerifiedThrough] = useState("");
  const [lastUpdated, setLastUpdated] = useState<{ at: string | null; by: string | null } | null>(
    null,
  );
  const [refsError, setRefsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminFeaturedQuizMetadataGet({ data: { p_quiz_id: entry.id } })
      .then((res) => {
        if (!active) return;
        if (!res.ok || !res.metadata) {
          logActionError(res.error, "featured quiz metadata load");
          setLoadError(errorMessage(res.error, "Metadata failed to load."));
          return;
        }
        const m = res.metadata;
        setRefsText(JSON.stringify(m.source_references as SourceReference[], null, 2));
        setNotes(m.verification_notes ?? "");
        setVerifiedThrough(m.verified_through_date ?? "");
        setLastUpdated({ at: m.updated_at, by: m.updated_by });
      })
      .catch((err: unknown) => {
        if (!active) return;
        logActionError(err, "featured quiz metadata load");
        setLoadError("Metadata failed to load.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [entry.id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    let refs: z.infer<typeof referenceSchema>;
    try {
      const parsed = referenceSchema.safeParse(JSON.parse(refsText.trim() || "[]"));
      if (!parsed.success) {
        setRefsError(parsed.error.issues[0]?.message ?? "Invalid references.");
        return;
      }
      refs = parsed.data;
    } catch {
      setRefsError("Not valid JSON. Use a list like the example below.");
      return;
    }
    setSaving(true);
    try {
      const result = await adminFeaturedQuizMetadataSet({
        data: {
          p_quiz_id: entry.id,
          p_source_references: refs,
          p_verification_notes: notes.trim(),
          p_verified_through_date: verifiedThrough || undefined,
        },
      });
      if (!result.ok) {
        logActionError(result.error, "featured quiz metadata save");
        toast.error(errorMessage(result.error, "Could not save metadata."));
        return;
      }
      toast.success("Sources & verification saved");
      onSaved();
      onBack();
    } catch (err) {
      logActionError(err, "featured quiz metadata save");
      toast.error("Could not save metadata.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <BackButton onClick={onBack} />
      <Panel eyebrow="Sources & verification" title={entry.title}>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : loadError ? (
          <ErrorBanner message={loadError} />
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <p className="text-xs text-foreground/55">
              Editorial metadata for featured quizzes, shown to players on the quiz page where
              supported.
              {lastUpdated?.at &&
                ` Last updated ${formatDateTime(lastUpdated.at)}${lastUpdated.by ? ` by ${lastUpdated.by}` : ""}.`}
            </p>

            <Field
              label="Source references (JSON list)"
              error={refsError ?? undefined}
              hint='Each item: { "url": "https://…", "title": "…", "accessed_at": "2026-10-01" }'
            >
              <textarea
                value={refsText}
                onChange={(e) => {
                  setRefsText(e.target.value);
                  setRefsError(null);
                }}
                rows={8}
                spellCheck={false}
                className={cn(inputClass, "font-mono text-xs")}
              />
            </Field>

            <Field label="Verification notes">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                maxLength={2000}
                className={inputClass}
              />
            </Field>

            <Field
              label="Verified through"
              hint={
                verifiedThrough
                  ? `Players see "Statistics updated through ${formatDate(verifiedThrough)}".`
                  : "Leave empty if not applicable."
              }
            >
              <input
                type="date"
                value={verifiedThrough}
                onChange={(e) => setVerifiedThrough(e.target.value)}
                className={cn(inputClass, "max-w-xs")}
              />
            </Field>

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={onBack}
                className="border border-border px-4 py-2 font-mono text-xs uppercase hover:border-foreground/40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-volt px-5 py-2 font-display text-base uppercase italic text-background skew-cta disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}
      </Panel>
    </div>
  );
}
