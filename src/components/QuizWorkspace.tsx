import { BarakaEditor } from "./admin/BarakaEditor";
import { feature } from "@/lib/baraka";
import { useBrandingProfiles } from "@/hooks/use-branding-profiles";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { HostShell } from "@/components/host-shell";
import { useHostStatus } from "@/hooks/use-host-status";
import { generateGameCode, seededShuffle } from "@/lib/game";
import { toastError, toastHostAccessError } from "@/lib/errors";
import {
  type QuizSection,
  type SectionableQuestion,
  type SessionSnapshot,
  buildSessionSnapshot,
  isQuestionFlow,
  validateQuizSections,
} from "@/lib/quiz/sections";
import { createQuizFromTemplate, duplicateQuizForOwner } from "@/lib/quiz/clone-and-seed";
import { STARTER_TEMPLATES } from "@/lib/quiz/templates";
import { toast } from "sonner";
import { HostAuthorizationCard } from "@/components/HostAuthorizationCard";
import { EmptyState, SkeletonList } from "@/components/EmptyState";
import { QuestionInbox } from "@/components/quiz/question-inbox";

import { HostWorkspace } from "./hosting/HostWorkspace";
import type { Settings } from "./hosting/model";
import { initial } from "./live/environment-config";
type Quiz = {
  id: string;
  title: string;
  description: string | null;
  time_per_question: number;
  created_at: string;
  question_count?: number;
};
export function QuizWorkspace({ mode }: { mode: "host" | "library" }) {
  const hosting = mode === "host";
  const {
    user,
    canHost,
    isAdmin,
    openHostingEnabled,
    authorization,
    loading: hostLoading,
    refresh: refreshHost,
  } = useHostStatus();
  const brands = useBrandingProfiles(hosting ? user?.id : undefined);
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [seedingSample, setSeedingSample] = useState(false);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [search, setSearch] = useState("");

  async function load() {
    if (!user) return;
    const { data, error } = await supabase
      .from("quizzes")
      .select("id,title,description,time_per_question,created_at,questions(count)")
      .eq("owner_principal_id", user.id)
      .is("archived_at", null)
      .order("created_at", { ascending: false });
    setLoadingQuizzes(false);
    if (error) {
      toastError(error, { context: "load quizzes", retry: load });
      return;
    }
    setQuizzes(
      ((data as Array<Quiz & { questions: { count: number }[] }> | null) ?? []).map((q) => ({
        ...q,
        question_count: q.questions?.[0]?.count ?? 0,
      })),
    );
  }

  async function archiveQuiz(quizId: string, title: string) {
    if (
      !confirm(
        `Archive "${title}"? It will leave your library. Past sessions and scores are preserved.`,
      )
    )
      return;
    const { error } = await supabase
      .from("quizzes")
      .update({ archived_at: new Date().toISOString() } as never)
      .eq("id", quizId);
    if (error) return toastError(error, { context: "archive quiz" });
    toast.success("Quiz deleted");
    setQuizzes((qs) => qs.filter((q) => q.id !== quizId));
  }

  async function duplicateQuiz(quizId: string) {
    if (!user || duplicatingId) return;
    setDuplicatingId(quizId);
    const { quiz, error } = await duplicateQuizForOwner(user.id, quizId);
    setDuplicatingId(null);
    if (error || !quiz) {
      toastError(error, { context: "duplicate quiz", fallback: "Couldn't duplicate quiz." });
      return;
    }
    setQuizzes((qs) => [quiz, ...qs]);
    toast.success(`Duplicated "${quiz.title}"`, {
      action: {
        label: "Edit",
        onClick: () => navigate({ to: "/quizzes/$id", params: { id: quiz.id } }),
      },
    });
  }

  async function trySampleQuiz() {
    if (!user || seedingSample) return;
    setSeedingSample(true);
    const { quizId, error } = await createQuizFromTemplate(user.id, STARTER_TEMPLATES[0]);
    setSeedingSample(false);
    if (error || !quizId) {
      toastError(error, {
        context: "create sample quiz",
        fallback: "Couldn't create sample quiz.",
      });
      return;
    }
    toast.success("5-question sample quiz created");
    navigate({ to: "/quizzes/$id", params: { id: quizId } });
  }

  useEffect(() => {
    load(); /* eslint-disable-next-line */
  }, [user?.id]);

  async function startSession(quizId: string, opts: Settings) {
    if (!user) return;
    if (!canHost) {
      toastHostAccessError({
        context: "start session pre-check",
        requestHostAccess: () => navigate({ to: "/request-hosting" }),
      });
      return;
    }
    setCreatingId(quizId);
    // Only playable questions enter the frozen session order; excluded ones stay stored in the quiz.
    const { data: qs, error: qsErr } = await supabase
      .from("questions")
      .select("id,position,question_type,section_id")
      .eq("quiz_id", quizId)
      .eq("is_playable", true)
      .order("position");
    if (qsErr || !qs || qs.length === 0) {
      setCreatingId(null);
      toast.error("Nothing to play yet. Include at least one question before starting a game.");
      return;
    }
    // Read the quiz's authoring layout so flat and categorized quizzes are
    // started differently. Absent or unrecognised values read as `flat`.
    const { data: quizRow, error: quizErr } = await supabase
      .from("quizzes")
      .select("question_flow")
      .eq("id", quizId)
      .maybeSingle();
    if (quizErr) {
      setCreatingId(null);
      toastError(quizErr, { context: "start session" });
      return;
    }
    const flow = isQuestionFlow(quizRow?.question_flow) ? quizRow.question_flow : "flat";
    const code = generateGameCode();

    let order: string[];
    let presentationMode: "flat" | "categorized" = "flat";
    let sectionSnapshot: SessionSnapshot | null = null;

    if (flow === "categorized") {
      // Load sections and validate before building anything, so an invalid
      // categorized quiz is refused rather than silently flattened.
      const { data: sectionRows, error: sectionErr } = await supabase
        .from("quiz_sections")
        .select("id,quiz_id,title,position,created_at")
        .eq("quiz_id", quizId);
      if (sectionErr) {
        setCreatingId(null);
        toastError(sectionErr, {
          context: "start session",
          fallback: "Could not load this quiz's sections.",
        });
        return;
      }
      const sections = (sectionRows as QuizSection[] | null) ?? [];
      const validation = validateQuizSections({
        flow: "categorized",
        sections,
        questions: qs as SectionableQuestion[],
      });
      if (!validation.ok) {
        setCreatingId(null);
        toast.error(validation.errors[0].message);
        return;
      }
      const built = buildSessionSnapshot("categorized", sections, qs as SectionableQuestion[]);
      order = built.questionOrder;
      presentationMode = "categorized";
      sectionSnapshot = built.snapshot ?? null;
    } else {
      // Flat quizzes keep the existing behaviour exactly: seeded shuffle of
      // playable question ids, no snapshot, no new validation requirements.
      order = seededShuffle(
        qs.map((q) => q.id),
        code,
      );
    }

    const { data, error } = await supabase
      .from("sessions")
      .insert({
        quiz_id: quizId,
        host_id: user.id,
        code,
        team_mode: opts.teamMode,
        branding_profile_id: opts.brandingProfileId || null,
        live_controls: {
          view: opts.view,
          reading: opts.reading,
          auto: opts.auto,
          explicitAuto: opts.auto,
          board: opts.board,
          music: opts.music,
          ticks: opts.ticks,
          effects: opts.effects,
        },
        live_environment: opts.theme === "custom" ? opts.custom : { ...initial, theme: opts.theme },
        show_crowd: opts.crowd,
        game_mode: opts.gameMode,
        question_order: order,
        presentation_mode: presentationMode,
        section_snapshot: sectionSnapshot as unknown as Json | null,
      })
      .select("id")
      .single();
    setCreatingId(null);
    if (error || !data) {
      toastError(error, {
        context: "start session",
        fallback: "Could not start the session.",
        retry: () => startSession(quizId, opts),
        onHostAccess: () => navigate({ to: "/request-hosting" }),
      });
      await refreshHost();
      return;
    }
    await refreshHost();
    navigate({ to: "/host/$sessionId", params: { sessionId: data.id } });
  }

  const filteredQuizzes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quizzes;
    return quizzes.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || (item.description ?? "").toLowerCase().includes(q),
    );
  }, [quizzes, search]);

  const hasSpotlight = !hosting && !!user && !hostLoading && isAdmin;
  const showSpotlight =
    hasSpotlight &&
    `${feature.title} Spotlight fan challenge music`
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  const total = quizzes.length + Number(hasSpotlight);
  const visible = filteredQuizzes.length + Number(showSpotlight);

  if (hosting)
    return (
      <HostShell title="Host" path="/hosting">
        {user && (
          <HostWorkspace
            key={user.id}
            owner={user.id}
            quizzes={quizzes}
            profiles={brands.data?.profiles ?? []}
            locked={!canHost || hostLoading || brands.isLoading}
            busy={!!creatingId || seedingSample || loadingQuizzes}
            launch={startSession}
            sample={trySampleQuiz}
          >
            {!canHost && <Link to="/request-hosting">Request hosting access →</Link>}
            {brands.isError && (
              <button onClick={() => brands.refetch()}>Retry branding profiles</button>
            )}
            <HostAuthorizationCard
              isAdmin={isAdmin}
              openHostingEnabled={openHostingEnabled}
              authorization={authorization}
              loading={hostLoading}
            />
          </HostWorkspace>
        )}
      </HostShell>
    );
  return (
    <HostShell title="Library" path="/dashboard">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <header className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl italic uppercase">
              My library
              <span className="text-volt">.</span>
            </h1>
            <p className="text-sm text-foreground/65 mt-2">Edit, copy or archive your quizzes.</p>
          </div>
          <Link to="/hosting" className="text-volt font-semibold">
            Host a game →
          </Link>
        </header>
        {canHost && <QuestionInbox quizzes={quizzes} onAccepted={() => void load()} />}

        {loadingQuizzes ? (
          <SkeletonList rows={3} height="h-24" />
        ) : total === 0 ? (
          <EmptyState
            eyebrow="Library"
            title="Build your first quiz"
            body="Quizzes are the source of every BrainBolt match. Create one from a template, paste questions, or let AI draft it — then start a live session and share the game code."
          >
            <button
              onClick={() => navigate({ to: "/create" })}
              className="bg-volt text-background font-display text-lg px-6 py-3 skew-cta active:scale-95"
            >
              CREATE A QUIZ
            </button>
            <button
              type="button"
              disabled={seedingSample}
              onClick={() => void trySampleQuiz()}
              className="border border-volt/40 text-volt px-5 py-3 font-mono text-xs uppercase hover:bg-volt/10 transition-colors disabled:opacity-50"
            >
              {seedingSample ? "Creating..." : "Try 5-Q sample quiz"}
            </button>
            <Link
              to="/arena"
              className="border border-border px-6 py-3 font-mono text-xs uppercase hover:border-volt hover:text-volt transition-colors"
            >
              See example challenges
            </Link>
          </EmptyState>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="font-mono text-xs uppercase text-foreground/50">
                {visible} of {total} quiz
                {total === 1 ? "" : "zes"}
              </p>
              {(hasSpotlight || total > 2 || search) && (
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter quizzes..."
                  aria-label="Filter quizzes"
                  className="w-full sm:w-64 bg-card border border-border px-3 py-2 font-mono text-xs focus:outline-none focus:border-volt"
                />
              )}
            </div>
            {hasSpotlight && (
              <div hidden={!showSpotlight}>
                <BarakaEditor key={user.id} library />
              </div>
            )}
            {visible === 0 ? (
              <div className="border border-border bg-card p-6 text-center font-mono text-xs uppercase text-foreground/50">
                No quizzes match &ldquo;{search}&rdquo;
              </div>
            ) : (
              <div className="grid gap-3">
                {filteredQuizzes.map((q) => (
                  <QuizCard
                    key={q.id}
                    quiz={q}
                    onDuplicate={() => duplicateQuiz(q.id)}
                    onDelete={() => archiveQuiz(q.id, q.title)}
                    duplicating={duplicatingId === q.id}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </HostShell>
  );
}

function QuizCard({
  quiz,
  onDuplicate,
  onDelete,
  duplicating,
}: {
  quiz: Quiz;
  onDuplicate: () => void;
  onDelete: () => void;
  duplicating: boolean;
}) {
  return (
    <div className="bg-card rounded-2xl p-5 flex flex-col gap-4 md:flex-row md:items-center">
      <div className="flex-1 min-w-0">
        <Link
          to="/quizzes/$id"
          params={{ id: quiz.id }}
          className="font-bold text-lg break-words hover:text-volt"
        >
          {quiz.title}
        </Link>
        <p className="font-mono text-xs uppercase text-foreground/40 mt-1">
          {quiz.question_count ?? 0} questions · {quiz.time_per_question}s/round
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/quizzes/$id"
          params={{ id: quiz.id }}
          className="rounded-xl bg-volt text-background font-bold px-5 py-2"
        >
          Edit
        </Link>
        <button
          type="button"
          onClick={onDuplicate}
          disabled={duplicating}
          title="Duplicate quiz"
          className="border border-border px-3 py-2.5 font-mono text-xs uppercase text-foreground/70 hover:border-volt hover:text-volt transition-colors disabled:opacity-40"
        >
          {duplicating ? "..." : "Copy"}
        </button>
        <button
          onClick={onDelete}
          title="Archive quiz"
          aria-label="Archive quiz"
          className="border border-border px-3 py-2.5 font-mono text-xs uppercase text-foreground/60 hover:border-pink-shock hover:text-pink-shock transition-colors"
        >
          Archive
        </button>
      </div>
    </div>
  );
}
