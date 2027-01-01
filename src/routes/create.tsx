// Brain Bolt — unified quiz creation entry point.
//
// Fast creation paths:
//   * Quick Start Templates — 1-click ready-to-edit / ready-to-play starter quizzes
//   * Blank Quiz — tailored fast setup (title, default round timer, layout)
//   * Quick Paste — paste from spreadsheets (TSV) or plain-text Q&A blocks
//   * From a Topic — inline generation and review
//   * From Material — direct signed upload + validation → /create/$jobId

import { Sparkles, Plus, ClipboardPaste, FileSpreadsheet } from "lucide-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { HostShell } from "@/components/host-shell";
import { useAuthUser } from "@/hooks/use-auth-user";
import { getQuestionType } from "@/lib/question-registry";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { generateQuestions } from "@/lib/api/ai.functions";
import { FRIENDLY_MESSAGES, SUPPORTED_AI_TYPES, type SupportedAiType } from "@/lib/ai/types";
import { validateQuiz, type BrainBoltQuestion } from "@/lib/quiz/validate";
import { AiQuestionBuilderPanel } from "@/components/quiz/AiQuestionBuilderPanel";
import {
  PREP_MAX_FILE_SIZE,
  prepConfirmUpload,
  prepUploadDocument,
} from "@/lib/api/prep.functions";
import { parseQuickQuestions } from "@/lib/quiz/quick-parse";
import { createQuizFromQuickPaste, createQuizFromTemplate } from "@/lib/quiz/clone-and-seed";
import { STARTER_TEMPLATES, type StarterTemplate } from "@/lib/quiz/templates";
import type { QuestionFlow } from "@/lib/quiz/sections";
import { toastError } from "@/lib/errors";
import { toast } from "sonner";

export const Route = createFileRoute("/create")({
  validateSearch: (s: Record<string, unknown>): { blank?: boolean } => ({
    blank: s.blank === true || undefined,
  }),
  component: CreateQuiz,
});

type SourceId = "blank" | "paste";
type Difficulty = "easy" | "medium" | "hard";

type Brief = {
  title: string;
  difficulty: Difficulty;
  questionCount: number;
  types: SupportedAiType[];
  instructions: string;
};

const DEFAULT_BRIEF: Brief = {
  title: "",
  difficulty: "medium",
  questionCount: 5,
  types: ["mcq", "true_false"],
  instructions: "",
};

const ALL_TYPES = SUPPORTED_AI_TYPES;
const TIME_PRESETS = [10, 15, 20, 30, 45];
const COUNT_PRESETS = [5, 10, 15, 20];
const TOPIC_CHIPS = [
  {
    label: "Cybersecurity Basics",
    topic: "Phishing awareness, strong passwords, and MFA best practices",
  },
  { label: "World Geography", topic: "World capitals, famous landmarks, and physical geography" },
  { label: "Science & Tech", topic: "Space exploration, computing history, and everyday physics" },
  {
    label: "Team Onboarding",
    topic: "Remote collaboration, agile ceremonies, and communication norms",
  },
];
const ACCEPTED_MATERIAL_EXTS = [".pdf", ".png", ".jpg", ".jpeg", ".webp"];

function fileExt(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

// Both creation paths use the principal-based ownership schema.
function createQuizShell(ownerId: string, title: string, seconds: number, flow: QuestionFlow) {
  return supabase
    .from("quizzes")
    .insert({
      owner_principal_id: ownerId,
      title,
      time_per_question: seconds,
      question_flow: flow,
    } as never)
    .select("id")
    .single();
}

function CreateQuiz() {
  const navigate = useNavigate();
  const { user } = useAuthUser();

  const [csvMode, setCsvMode] = useState(false);
  const [source, setSource] = useState<SourceId | null>(Route.useSearch().blank ? "blank" : null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Shared / AI brief state
  const [brief, setBrief] = useState<Brief>({ ...DEFAULT_BRIEF });
  const [topic, setTopic] = useState("");

  const [material, setMaterial] = useState(false);
  const [aiTitle, setAiTitle] = useState("");
  const [review, setReview] = useState<{
    quizId: string;
    questions: BrainBoltQuestion[];
    warnings: string[];
  } | null>(null);
  const [pendingQuiz, setPendingQuiz] = useState<{ id: string; title: string } | null>(null);
  const generating = useRef(false);
  // Blank quiz state
  const [blankTime, setBlankTime] = useState(20);
  const [blankFlow, setBlankFlow] = useState<QuestionFlow>("flat");
  const [seedStarterQuestion, setSeedStarterQuestion] = useState(true);

  // Quick paste state
  const [pasteText, setPasteText] = useState("");
  const [pasteTime, setPasteTime] = useState(20);

  // Material upload state
  const [file, setFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);

  // Submission state
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [templateBusyId, setTemplateBusyId] = useState<string | null>(null);

  const updateBrief = useCallback((patch: Partial<Brief>) => {
    setBrief((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    if (source) setDialogOpen(true);
  }, [source]);

  const toggleType = useCallback((t: SupportedAiType) => {
    setBrief((prev) => ({
      ...prev,
      types: prev.types.includes(t) ? prev.types.filter((x) => x !== t) : [...prev.types, t],
    }));
  }, []);

  const parsedPaste = source === "paste" ? parseQuickQuestions(pasteText) : null;

  if (!user) {
    return (
      <HostShell>
        <div className="max-w-3xl mx-auto px-6 py-10 space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-pink-shock">Sign in</p>
          <p className="text-foreground/70">Sign in to create a quiz.</p>
          <Link
            to="/dashboard"
            className="inline-block border border-border px-4 py-2 font-mono text-xs uppercase hover:border-volt hover:text-volt transition-colors"
          >
            Back to dashboard
          </Link>
        </div>
      </HostShell>
    );
  }

  function resetDialogState() {
    setDialogOpen(false);
    setSource(null);
    setUploadError(null);
    setUploadStage(null);
    updateBrief({ title: "" });

    setFile(null);
    setPasteText("");
    setPasteTime(20);
    setBlankTime(20);
    setBlankFlow("flat");
    setSeedStarterQuestion(true);
  }

  async function launchTemplate(template: StarterTemplate) {
    if (!user || templateBusyId) return;
    setTemplateBusyId(template.id);
    const { quizId, error } = await createQuizFromTemplate(user.id, template);
    setTemplateBusyId(null);
    if (error || !quizId) {
      toastError(error, {
        context: "create quiz from template",
        fallback: "Couldn't create quiz.",
      });
      return;
    }
    toast.success(`"${template.name}" ready`);
    navigate({ to: "/quizzes/$id", params: { id: quizId } });
  }

  async function startBlankQuiz(e?: React.FormEvent) {
    e?.preventDefault();
    const title = brief.title.trim();
    if (!title) {
      setUploadError("Give your quiz a title first.");
      return;
    }
    setCreating(true);
    setUploadError(null);
    try {
      const { data, error } = await createQuizShell(user!.id, title, blankTime, blankFlow);
      if (error || !data) {
        setUploadError("Couldn't create the quiz. Try again.");
        return;
      }

      if (seedStarterQuestion) {
        await supabase.from("questions").insert({
          quiz_id: data.id,
          text: "Question 1",
          options: ["Option A", "Option B", "Option C", "Option D"],
          correct_index: 0,
          position: 0,
          point_value: 1000,
          question_type: "mcq",
          image_url: null,
          double_points: false,
          max_distance_km: 5000,
        } as never);
      }

      setDialogOpen(false);
      navigate({
        to: "/quizzes/$id",
        params: { id: data.id },
        hash: csvMode ? "import-csv" : undefined,
      });
    } catch (err) {
      console.error("[create/blank] failed", err);
      setUploadError("Couldn't create the quiz. Try again.");
    } finally {
      setCreating(false);
    }
  }

  async function startQuickPasteQuiz() {
    const title = brief.title.trim();
    if (!title) {
      setUploadError("Give your quiz a title first.");
      return;
    }
    if (!parsedPaste || parsedPaste.questions.length === 0) {
      setUploadError("Paste at least one valid question before creating.");
      return;
    }
    setCreating(true);
    setUploadError(null);
    try {
      const { quizId, error } = await createQuizFromQuickPaste(user!.id, {
        title,
        timePerQuestion: pasteTime,
        questions: parsedPaste.questions,
      });
      if (error || !quizId) {
        setUploadError("Couldn't create the quiz. Try again.");
        return;
      }
      toast.success(
        `Created "${title}" with ${parsedPaste.questions.length} question${parsedPaste.questions.length === 1 ? "" : "s"}`,
      );
      setDialogOpen(false);
      navigate({ to: "/quizzes/$id", params: { id: quizId } });
    } catch (err) {
      console.error("[create/paste] failed", err);
      setUploadError("Couldn't create the quiz. Try again.");
    } finally {
      setCreating(false);
    }
  }

  async function startTopicQuiz() {
    if (generating.current || !user || creating) return;
    const subject = topic.trim();
    if (!subject) return setUploadError("Enter a topic first.");
    if (!brief.types.length) return setUploadError("Choose at least one question type in Options.");
    const title = aiTitle.trim() || subject;
    generating.current = true;
    setCreating(true);
    setUploadError(null);
    try {
      // The generator checks quiz ownership. Keep the same target on retries.
      let quizId = pendingQuiz?.id;
      if (!quizId || pendingQuiz?.title !== title) {
        const { data, error } = await createQuizShell(user.id, title, 20, "flat");
        if (error || !data) {
          setUploadError("Couldn't create the draft. Check your hosting access and connection.");
          return;
        }
        quizId = data.id;
        setPendingQuiz({ id: data.id, title });
      }

      const result = await generateQuestions({
        data: {
          quizId,
          topic: subject,
          count: brief.questionCount,
          difficulty: brief.difficulty,
          types: brief.types,
          instructions: brief.instructions.trim() || undefined,
        },
      });
      if (result.error || !result.draft) {
        setUploadError(FRIENDLY_MESSAGES[result.error ?? "unknown"]);
        return;
      }
      if (!result.draft.questions.length || !validateQuiz(result.draft).valid) {
        setUploadError(FRIENDLY_MESSAGES.validation_failed);
        return;
      }
      setReview({ quizId, questions: result.draft.questions, warnings: result.warnings ?? [] });
    } catch {
      setUploadError(
        "Couldn't reach the generator. Check your connection and sign-in, then retry.",
      );
    } finally {
      generating.current = false;
      setCreating(false);
    }
  }
  function onMaterialFileChange(f: File | null) {
    setUploadError(null);
    if (!f) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_MATERIAL_EXTS.includes(fileExt(f.name))) {
      setFile(null);
      setUploadError("Unsupported file type. Upload a PDF, PNG, JPEG, or WebP.");
      return;
    }
    if (f.size > PREP_MAX_FILE_SIZE) {
      setFile(null);
      setUploadError("File exceeds the 25 MB limit.");
      return;
    }
    setFile(f);
  }

  async function startMaterialPrep() {
    if (!file) {
      setUploadError("Choose a PDF or image to upload.");
      return;
    }
    if (!ACCEPTED_MATERIAL_EXTS.includes(fileExt(file.name))) {
      setUploadError("Unsupported file type. Upload a PDF, PNG, JPEG, or WebP.");
      return;
    }
    setCreating(true);
    setUploadError(null);
    try {
      setUploadStage("Requesting upload slot...");
      const started = await prepUploadDocument({
        data: { fileName: file.name, mimeType: file.type },
      });
      if (started.error || !started.uploadUrl || !started.jobId) {
        setUploadError(
          started.error === "not_authorized"
            ? "You're not allowed to start a preparation job."
            : started.error === "over_limit"
              ? "AI preparation is temporarily unavailable."
              : "Couldn't start the upload. Try again.",
        );
        return;
      }

      setUploadStage("Uploading file...");
      const putRes = await fetch(started.uploadUrl, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!putRes.ok) {
        setUploadError("The file upload failed. Try again.");
        return;
      }

      setUploadStage("Validating document...");
      const confirmed = await prepConfirmUpload({ data: { jobId: started.jobId } });
      if (confirmed.error) {
        const confirmErrors: Record<string, string> = {
          validation_failed: "Unsupported file type or the file could not be read.",
          over_limit: "File exceeds the size or page limit.",
          not_authorized: "You don't have permission to access this upload. Try again.",
          "not-found": "Upload not found. Start a new preparation.",
          principal_resolve_failed: "Couldn't resolve your account. Sign in again and try again.",
          invalid_state: "This upload was already processed. Start a new preparation.",
          download_failed: "Couldn't read the uploaded file from storage. Try again.",
        };
        setUploadError(
          confirmErrors[confirmed.error] ?? "Couldn't validate the upload. Try again.",
        );
        return;
      }

      setDialogOpen(false);
      navigate({ to: "/create/$jobId", params: { jobId: started.jobId } });
    } catch (err) {
      console.error("[create/material] failed", err);
      setUploadError("Couldn't complete the upload. Try again.");
    } finally {
      setCreating(false);
      setUploadStage(null);
    }
  }

  return (
    <HostShell title="Create a Quiz">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-5">
        <header className="flex items-center justify-between">
          <h1 className="font-display italic uppercase text-4xl sm:text-5xl">
            Create a quiz<span className="text-volt">.</span>
          </h1>
          <Link to="/dashboard" className="text-sm text-foreground/70 hover:text-volt">
            My quizzes ↗
          </Link>
        </header>
        <section className="relative isolate overflow-hidden rounded-3xl border border-white/15 bg-linear-to-br from-[#201737] via-[#42287f] to-[#7964ff] p-5 sm:p-8">
          <img
            src="/studio-planet.svg"
            alt=""
            className="absolute -z-10 right-0 top-0 h-full w-[36%] hidden md:block"
          />
          <div className="md:w-[65%] space-y-4">
            <p className="flex items-center gap-2 text-volt text-xs uppercase tracking-widest">
              <Sparkles size={16} /> AI assistant
            </p>

            <fieldset disabled={creating} className="min-w-0 space-y-4">
              <div className="flex gap-2 text-sm">
                {["Topic", "PDF or image"].map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    disabled={Boolean(review)}
                    aria-pressed={material === Boolean(i)}
                    onClick={() => {
                      setMaterial(Boolean(i));
                      setUploadError(null);
                    }}
                    className="rounded-lg px-4 py-2 bg-black/25 aria-pressed:bg-white aria-pressed:text-black font-semibold"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {material ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label className="font-mono text-[10px] uppercase text-foreground/60 block">
                      Source file (PDF, PNG, JPEG, WebP · max 25 MB)
                    </label>
                    <label className="block w-full rounded-xl border border-dashed border-border bg-background/40 p-6 cursor-pointer hover:border-volt focus-within:outline-2 focus-within:outline-volt transition-colors text-center">
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        aria-label="Source file"
                        className="sr-only"
                        onChange={(e) => onMaterialFileChange(e.target.files?.[0] ?? null)}
                      />
                      {file ? (
                        <div className="space-y-1 break-all">
                          <p className="font-mono text-xs uppercase text-volt">{file.name}</p>
                          <p className="font-mono text-[10px] text-foreground/50">
                            {(file.size / 1024 / 1024).toFixed(2)} MB · Click to swap
                          </p>
                        </div>
                      ) : (
                        <p className="font-mono text-xs uppercase text-foreground/60">
                          Click to choose PDF or image
                        </p>
                      )}
                    </label>
                    {uploadStage && (
                      <p className="font-mono text-xs uppercase text-cyan-jolt">{uploadStage}</p>
                    )}
                    <p className="font-mono text-[10px] text-foreground/50">
                      After upload, you&apos;ll pick pages and configure difficulty on the
                      preparation screen.
                    </p>
                  </div>

                  <button
                    disabled={!file || creating}
                    onClick={startMaterialPrep}
                    className="bg-volt text-black font-bold rounded-xl px-5 py-3 disabled:opacity-50"
                  >
                    {creating ? "Uploading…" : "Prepare material"}
                  </button>
                </div>
              ) : review ? (
                <div className="space-y-3">
                  <h2 className="font-bold text-xl">Review your questions</h2>
                  <p className="break-words">{aiTitle.trim() || topic}</p>
                  <p className="text-sm">
                    Edit or remove questions below, then add them to your quiz. They stay out of
                    play until you enable them in the editor.
                  </p>
                  <button
                    className="underline text-sm"
                    onClick={() => {
                      if (window.confirm("Discard these generated questions and edit the topic?"))
                        setReview(null);
                    }}
                  >
                    Discard draft questions
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="text-2xl font-bold">What’s your quiz about?</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void startTopicQuiz();
                    }}
                    className="flex flex-col sm:flex-row rounded-2xl p-2 bg-black/70 gap-2"
                  >
                    <input
                      aria-label="Quiz topic"
                      maxLength={200}
                      required
                      className="p-3 min-w-0 w-full sm:flex-1"
                      placeholder="Try “Planets of the solar system”"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                    />
                    <button className="shrink-0 rounded-xl bg-volt text-black px-5 py-3 font-bold text-sm">
                      {creating
                        ? "Generating…"
                        : pendingQuiz
                          ? "Retry generation"
                          : "Generate quiz"}
                    </button>
                  </form>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold [&>*]:rounded-lg [&>*]:bg-black/35 [&>*]:p-2 [&>select>option]:bg-card">
                    <select
                      aria-label="Question count"
                      value={brief.questionCount}
                      onChange={(e) => updateBrief({ questionCount: Number(e.target.value) })}
                    >
                      {COUNT_PRESETS.map((n) => (
                        <option key={n} value={n}>
                          {n} questions
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Difficulty"
                      value={brief.difficulty}
                      onChange={(e) => updateBrief({ difficulty: e.target.value as Difficulty })}
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>

                  <details className="rounded-xl bg-black/25 p-3 text-sm">
                    <summary className="cursor-pointer">
                      Options · {brief.types.length} question types
                    </summary>
                    <div className="space-y-4 mt-4">
                      <label className="block">
                        Quiz title (optional)
                        <input
                          className="w-full bg-background p-3 rounded-lg mt-1"
                          maxLength={200}
                          placeholder={topic || "Uses your topic"}
                          value={aiTitle}
                          onChange={(e) => setAiTitle(e.target.value)}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {TOPIC_CHIPS.map((chip) => (
                          <button
                            type="button"
                            key={chip.label}
                            className="rounded-lg bg-white/10 px-3 py-2"
                            onClick={() => setTopic(chip.topic)}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <label className="font-mono text-[10px] uppercase text-foreground/60">
                          Question types
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ALL_TYPES.map((t) => {
                            const isSelected = brief.types.includes(t);
                            return (
                              <label
                                key={t}
                                className={`flex items-center gap-2 p-2.5 border cursor-pointer transition-colors ${
                                  isSelected
                                    ? "border-volt text-volt bg-volt/5"
                                    : "border-border text-foreground/70 hover:border-foreground/40"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleType(t)}
                                  className="accent-volt"
                                />
                                <span className="font-mono text-[10px] uppercase">
                                  {getQuestionType(t).label}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="font-mono text-[10px] uppercase text-foreground/60 block">
                          Additional instructions (optional, max 500 chars)
                        </label>
                        <textarea
                          value={brief.instructions}
                          onChange={(e) =>
                            updateBrief({ instructions: e.target.value.slice(0, 500) })
                          }
                          rows={2}
                          placeholder="e.g. Focus on practical applications, not just theory."
                          className="w-full bg-background border border-border p-3 font-sans text-sm focus:outline-none focus:border-volt"
                        />
                      </div>
                    </div>
                  </details>
                  {creating && (
                    <p role="status">Writing {brief.questionCount} questions for review…</p>
                  )}
                </>
              )}
            </fieldset>
            {!source && uploadError && (
              <div role="alert" className="bg-black/60 p-3 rounded-xl text-sm">
                {uploadError}
                {!material && pendingQuiz && (
                  <Link
                    className="block underline mt-2"
                    to="/quizzes/$id"
                    params={{ id: pendingQuiz.id }}
                  >
                    Open the saved quiz in the editor
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>
        {review && !material && (
          <AiQuestionBuilderPanel
            quizId={review.quizId}
            initialReview={review}
            initialInstructions={brief.instructions}
            startPosition={0}
            currentQuestionCount={0}
            onInsert={async () => {
              await navigate({ to: "/quizzes/$id", params: { id: review.quizId } });
            }}
          />
        )}
        {!creating && !review && (
          <>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  ["blank", Plus, "Blank quiz", "Start from scratch", "text-volt"],
                  [
                    "paste",
                    ClipboardPaste,
                    "Quick paste",
                    "Bring your own questions",
                    "text-violet-300",
                  ],
                  ["csv", FileSpreadsheet, "Import CSV", "Use a spreadsheet", "text-teal-300"],
                ] as const
              ).map(([key, Icon, title, hint, color]) => (
                <button
                  key={key}
                  onClick={() => {
                    setCsvMode(key === "csv");
                    setSeedStarterQuestion(key !== "csv");
                    setUploadError(null);
                    setSource(key === "paste" ? "paste" : "blank");
                  }}
                  className="flex items-center gap-3 text-left rounded-2xl border border-border bg-card hover:border-volt p-4 lg:p-6"
                >
                  <Icon className={`size-11 shrink-0 rounded-xl bg-current/10 p-3 ${color}`} />
                  <span className="flex-1 font-bold text-sm">
                    {title}
                    <span className="block text-xs font-normal text-foreground/60 mt-1">
                      {hint}
                    </span>
                  </span>
                  ↗
                </button>
              ))}
            </div>
            <h2 className="pt-4 text-xl font-bold">Start with a template</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {STARTER_TEMPLATES.map((t, i) => (
                <button
                  key={t.id}
                  title={t.description}
                  disabled={templateBusyId !== null}
                  onClick={() => void launchTemplate(t)}
                  className="rounded-2xl border border-border overflow-hidden bg-card text-left hover:border-volt disabled:opacity-60"
                >
                  <div
                    className={`relative isolate flex items-end p-4 min-h-36 ${["bg-blue-600", "bg-rose-700", "bg-teal-700", "bg-fuchsia-700"][i]}`}
                  >
                    <img
                      alt=""
                      src={`/arena/photos/${["nature", "books", "city", "tech"][i]}.webp`}
                      className="absolute inset-0 size-full object-cover mix-blend-luminosity opacity-70 -z-20"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-black/85 to-transparent -z-10" />
                    <span className="font-display italic uppercase text-xl sm:text-2xl">
                      {templateBusyId === t.id ? "Creating…" : t.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between p-3 text-xs text-foreground/75">
                    {t.tag}
                    <span>{t.durationLabel}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}{" "}
        {/* Step 2: Source-tailored Dialog */}
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            if (!open && !creating) resetDialogState();
            else if (open) setDialogOpen(true);
          }}
        >
          <DialogTrigger asChild>
            <button type="button" style={{ display: "none" }} />
          </DialogTrigger>
          <DialogContent className="flex flex-col max-h-[88vh] sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {source === "paste"
                  ? "Quick Paste Quiz"
                  : csvMode
                    ? "Import CSV"
                    : "New Blank Quiz"}
              </DialogTitle>
              <DialogDescription>
                {source === "paste"
                  ? "Paste questions from a spreadsheet or plain text."
                  : csvMode
                    ? "Create an empty quiz, then choose Import CSV in question tools."
                    : "Choose your quiz settings and start editing."}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto space-y-4 py-2">
              {source === "blank" && (
                <form id="blank-quiz-form" onSubmit={startBlankQuiz} className="space-y-4">
                  <div className="space-y-2">
                    <label className="font-mono text-[10px] uppercase text-foreground/60">
                      Quiz title
                    </label>
                    <input
                      value={brief.title}
                      onChange={(e) => updateBrief({ title: e.target.value })}
                      placeholder="e.g. Friday Engineering Trivia"
                      className="w-full bg-background border border-border p-3 font-sans text-sm focus:outline-none focus:border-volt"
                      autoFocus
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-mono text-[10px] uppercase text-foreground/60">
                      Default seconds per round
                    </label>
                    <div className="flex flex-wrap gap-2 items-center">
                      {TIME_PRESETS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setBlankTime(sec)}
                          className={`px-3 py-2 font-mono text-xs border transition-colors ${
                            blankTime === sec
                              ? "border-volt bg-volt/10 text-volt"
                              : "border-border text-foreground/70 hover:border-volt/50"
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={blankTime}
                        onChange={(e) =>
                          setBlankTime(Math.max(5, Math.min(120, Number(e.target.value) || 20)))
                        }
                        className="w-20 bg-background border border-border p-2 font-mono text-xs text-center focus:outline-none focus:border-volt"
                        aria-label="Custom seconds per round"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="font-mono text-[10px] uppercase text-foreground/60">
                      Quiz structure
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBlankFlow("flat")}
                        className={`p-3 border text-left transition-colors ${
                          blankFlow === "flat"
                            ? "border-volt bg-volt/10 text-volt"
                            : "border-border text-foreground/70 hover:border-volt/50"
                        }`}
                      >
                        <p className="font-mono text-xs uppercase">Standard</p>
                        <p className="text-[11px] text-foreground/50 mt-0.5">
                          Single continuous round order
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlankFlow("categorized")}
                        className={`p-3 border text-left transition-colors ${
                          blankFlow === "categorized"
                            ? "border-volt bg-volt/10 text-volt"
                            : "border-border text-foreground/70 hover:border-volt/50"
                        }`}
                      >
                        <p className="font-mono text-xs uppercase">Categorized</p>
                        <p className="text-[11px] text-foreground/50 mt-0.5">
                          Grouped into named sections
                        </p>
                      </button>
                    </div>
                  </div>

                  {!csvMode && (
                    <label className="flex items-center gap-2 border border-border bg-background/40 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={seedStarterQuestion}
                        onChange={(e) => setSeedStarterQuestion(e.target.checked)}
                        className="accent-volt"
                      />
                      <span className="font-mono text-xs text-foreground/80">
                        Pre-create Question 1 so I can start typing immediately
                      </span>
                    </label>
                  )}
                </form>
              )}

              {source === "paste" && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="font-mono text-[10px] uppercase text-foreground/60">
                        Quiz title
                      </label>
                      <input
                        value={brief.title}
                        onChange={(e) => updateBrief({ title: e.target.value })}
                        placeholder="e.g. Biology Chapter 4"
                        className="w-full bg-background border border-border p-3 font-sans text-sm focus:outline-none focus:border-volt"
                        autoFocus
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase text-foreground/60">
                        Time / round (s)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={pasteTime}
                        onChange={(e) =>
                          setPasteTime(Math.max(5, Math.min(120, Number(e.target.value) || 20)))
                        }
                        className="w-full bg-background border border-border p-3 font-mono text-sm text-center focus:outline-none focus:border-volt"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-mono text-[10px] uppercase text-foreground/60">
                        Paste questions
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setPasteText(
                            [
                              "1. What does HTTP stand for?",
                              "*A) HyperText Transfer Protocol",
                              "B) High Transmission Text Process",
                              "C) Host Transport Protocol",
                              "",
                              "2. Earth is the third planet from the Sun.",
                              "Answer: TRUE",
                              "",
                              "TEXT: Capital of Australia? -> Canberra;Canberra ACT",
                            ].join("\n"),
                          )
                        }
                        className="font-mono text-[10px] uppercase text-volt hover:underline"
                      >
                        Insert example
                      </button>
                    </div>
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      rows={7}
                      placeholder={
                        "Paste from Google Sheets/Excel (Question\\tOptA\\tOptB\\tOptC\\tOptD\\tCorrect)\nor plain text:\n1. Question?\n*A) Right answer\nB) Wrong answer"
                      }
                      className="w-full bg-background border border-border p-3 font-mono text-xs focus:outline-none focus:border-volt"
                    />
                  </div>

                  {parsedPaste && (
                    <div className="border border-border bg-background/40 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase text-volt">
                          Detected {parsedPaste.questions.length} question
                          {parsedPaste.questions.length === 1 ? "" : "s"}
                        </span>
                        {parsedPaste.warnings.length > 0 && (
                          <span className="font-mono text-[10px] uppercase text-amber-spark">
                            {parsedPaste.warnings.length} note
                            {parsedPaste.warnings.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      {parsedPaste.warnings.length > 0 && (
                        <ul className="space-y-0.5 max-h-24 overflow-y-auto">
                          {parsedPaste.warnings.map((w, i) => (
                            <li key={i} className="font-mono text-[10px] text-amber-spark">
                              ! {w}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {uploadError && (
                <div className="border border-pink-shock/40 bg-pink-shock/5 p-3 font-mono text-xs uppercase text-pink-shock">
                  {uploadError}
                </div>
              )}
            </div>

            <DialogFooter>
              <button
                type="button"
                disabled={creating}
                onClick={resetDialogState}
                className="border border-border px-4 py-2 font-mono text-xs uppercase hover:border-volt hover:text-volt transition-colors disabled:opacity-40"
              >
                Cancel
              </button>
              {source === "blank" ? (
                <button
                  type="submit"
                  form="blank-quiz-form"
                  disabled={creating || !brief.title.trim()}
                  className="bg-volt text-background font-display text-sm uppercase px-6 py-3 skew-cta disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {creating ? "Creating…" : "Create & Open Editor"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startQuickPasteQuiz}
                  disabled={
                    creating ||
                    !brief.title.trim() ||
                    !parsedPaste ||
                    parsedPaste.questions.length === 0
                  }
                  className="bg-volt text-background font-display text-sm uppercase px-6 py-3 skew-cta disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {creating
                    ? "Creating…"
                    : `Create Quiz (${parsedPaste?.questions.length ?? 0} Qs)`}
                </button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </HostShell>
  );
}
