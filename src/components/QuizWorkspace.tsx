import { Library } from "./product/Library";
import type { Book as Quiz } from "@/lib/library";
import { BarakaEditor } from "./admin/BarakaEditor";
import { feature } from "@/lib/baraka";
import { useBrandingProfiles } from "@/hooks/use-branding-profiles";
import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useRef } from "react";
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
export function QuizWorkspace({
  mode,
  initialSearch,
}: {
  initialSearch?: { quiz?: string; panel?: string; starter?: string };
  mode: "host" | "library";
}) {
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
  const latest = useRef(0);
  const [ready, setReady] = useState("");

  const owner = user?.id;
  const load = useCallback(
    async function load() {
      if (!owner) return;
      const token = ++latest.current;
      const all: Quiz[] = [];
      for (let offset = 0; ; offset += 250) {
        const request = supabase
          .from("quizzes")
          .select(
            "id,title,description,time_per_question,created_at,archived_at,arena_publication_status,arena_category,play_count,questions(count)",
          )
          .eq("owner_principal_id", owner)
          .order("created_at", { ascending: false })
          .order("id")
          .range(offset, offset + 249);
        const { data, error } = await (hosting ? request.is("archived_at", null) : request);
        if (token !== latest.current) return;
        if (error) {
          setLoadingQuizzes(false);
          toastError(error, { context: "load quizzes", retry: load });
          return;
        }
        const batch = data as unknown as Array<Quiz & { questions: { count: number }[] }>;
        all.push(...batch.map((q) => ({ ...q, question_count: q.questions?.[0]?.count ?? 0 })));
        if (batch.length < 250) break;
      }
      setReady(owner);
      setQuizzes(all);
      setLoadingQuizzes(false);
    },
    [owner, hosting],
  );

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
      .eq("id", quizId)
      .eq("owner_principal_id", user!.id)
      .select("id")
      .single();
    if (error) return toastError(error, { context: "archive quiz" });
    toast.success("Archived to Trash");
    await load();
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
    await load();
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
    setQuizzes([]);
    setReady("");
    setLoadingQuizzes(true);
    void load();
  }, [load]);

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

  const hasSpotlight = !!user && !hostLoading && isAdmin;
  const active = quizzes.filter((q) => !q.archived_at);
  async function prepare(index: number) {
    if (!user || seedingSample || !canHost) return;
    setSeedingSample(true);
    try {
      const { quizId, error } = await createQuizFromTemplate(user.id, STARTER_TEMPLATES[index]);
      if (!quizId || error) {
        toastError(error, { context: "prepare starter" });
        return;
      }
      await load();
      toast.success("Saved to your Library");
      return quizId;
    } catch {
      toast.error("Could not prepare the template.");
    } finally {
      setSeedingSample(false);
    }
  }
  if (hosting)
    return (
      <HostShell title="Host">
        {user && (
          <HostWorkspace
            key={user.id + JSON.stringify(initialSearch)}
            initialSearch={initialSearch}
            prepare={prepare}
            owner={user.id}
            quizzes={ready === user.id ? active : []}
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
      {loadingQuizzes ? (
        <SkeletonList rows={3} height="h-24" />
      ) : user && ready !== user.id ? (
        <button onClick={() => void load()}>Reload quizzes</button>
      ) : (
        user && (
          <>
            <Library
              key={user.id}
              owner={user.id}
              books={quizzes}
              copy={duplicateQuiz}
              archive={archiveQuiz}
              busy={duplicatingId}
              reload={load}
              spotTitle={feature.title}
              spotlight={hasSpotlight ? <BarakaEditor key={user.id} library /> : null}
              inbox={canHost && <QuestionInbox quizzes={active} onAccepted={() => void load()} />}
            />
            {!quizzes.length && !hasSpotlight && (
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
            )}
          </>
        )
      )}
    </HostShell>
  );
}
