import { rankPlayers } from "@/lib/ranking";
import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buildSessionSnapshot, validateQuizSections } from "@/lib/quiz/sections";
import { getAnswerKind, getQuestionType, liveRevealBlur } from "@/lib/question-registry";
import { seededShuffle } from "@/lib/game";
import { getQuestionIntroTiming } from "@/lib/question-intro-timing";
import { playSound } from "@/lib/sound";
import { QuestionIntro } from "../QuestionIntro";
import { QuestionView } from "../live/QuestionView";
import { Environment, EventMark } from "../live/Environment";
import { Choices, NumberReveal, ResponseWall, SortReveal } from "../live/Signature";
import { groupResponses } from "../live/responses";
import { Results } from "../live/Show";
import { LiveLogo } from "../lobby/LiveLobby";
import { IslandPodium } from "../lobby/IslandFinale";
import { PlayerAvatar } from "../PlayerAvatar";
import { MapPicker } from "../MapPicker";
import { ConfidencePlayer } from "../confidence/ConfidencePlayer";
import { boardDue, type Settings } from "./model";
import {
  simulate,
  finishRound,
  roster,
  quality,
  type Attempt,
  type Slide,
  type Phase,
} from "./rehearsal-model";
import "./rehearsal.css";

type Props = {
  owner: string;
  quiz: { id: string; title: string; time_per_question: number };
  config: Settings;
  exit: () => void;
  brand?: string;
};
async function loadSlides(owner: string, id: string) {
  const { data: quiz, error } = await supabase
    .from("quizzes")
    .select("question_flow")
    .eq("owner_principal_id", owner)
    .eq("id", id)
    .single();
  if (error || !quiz) throw Error("Could not load your quiz.");
  const { data, error: err } = await supabase
    .from("questions")
    .select("*")
    .eq("quiz_id", id)
    .eq("is_playable", true)
    .order("position");
  if (err) throw Error("Could not load questions.");
  if (!data.length) throw Error("Add a playable question before rehearsing.");
  const slides = data.map((q) => ({
    ...q,
    options: Array.isArray(q.options) ? q.options.map(String) : [],
  }));
  if (quiz.question_flow !== "categorized") return seededShuffle(slides, crypto.randomUUID());
  const { data: sections, error: se } = await supabase
    .from("quiz_sections")
    .select("id,quiz_id,title,position,created_at")
    .eq("quiz_id", id);
  if (se) throw Error("Could not load sections.");
  const checked = validateQuizSections({ flow: "categorized", sections, questions: slides });
  if (!checked.ok) throw Error(checked.errors[0].message);
  const byId = new Map(slides.map((q) => [q.id, q]));
  const { questionOrder, snapshot } = buildSessionSnapshot("categorized", sections, slides);
  return questionOrder.map((key) => ({
    ...byId.get(key)!,
    section: snapshot?.sections.find((s) => s.question_ids.includes(key))?.title,
  }));
}
export default function Rehearsal(props: Props) {
  const { owner, quiz, exit } = props;
  const query = useQuery({
    queryKey: ["rehearse", owner, quiz.id],
    queryFn: () => loadSlides(owner, quiz.id),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });
  if (!query.data)
    return (
      <div className="hub">
        <h2>{query.error?.message ?? "Preparing rehearsal…"}</h2>
        <button onClick={exit}>Back to Host</button>
        {query.error && <button onClick={() => query.refetch()}>Retry</button>}
      </div>
    );
  return <Room {...props} slides={query.data} />;
}
export function Room({
  quiz,
  config,
  exit,
  slides,
  brand,
}: Props & { slides: (Slide & { section?: string })[] }) {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [index, setIndex] = useState(0);
  const [view, screen] = useState(config.view);
  const [seats, players] = useState(() => roster(6));
  const [elapsed, clock] = useState(0);
  const [paused, pause] = useState(false);
  const [extra, add] = useState(0);
  const [answer, lock] = useState<Attempt | null>(null);
  const [pending, stage] = useState<Attempt | null>(null);
  const [manual, control] = useState(false);
  const [notes, write] = useState("");
  const [auto, toggle] = useState(config.auto);
  const [skipped, skip] = useState(false);
  const [replay, restart] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const q = slides[index],
    last = index === slides.length - 1;
  const player = view === "player",
    remote = view === "presenter";
  const live = phase === "question";
  const reading = config.reading * 1000;
  const total = (q.time_limit_sec ?? quiz.time_per_question ?? 20) * 1000 + extra;
  const timing = getQuestionIntroTiming({
    startedAtIso: new Date(1000).toISOString(),
    nowMs: 1000 + elapsed,
    readingSeconds: config.reading,
    timeLimitMs: total,
    hasQuestion: true,
    revealed: false,
  });
  const { inIntro, questionRemainingSec: seconds, questionRemainingMs: left } = timing;
  const ready = live && !inIntro;
  const ms = Math.max(0, elapsed - reading);
  const confidence = config.gameMode === "confidence_level" && q.question_type !== "feedback";
  const autoAnswers = useMemo(
    () =>
      seats.map((_, i) =>
        simulate(
          q,
          i,
          index,
          (q.time_limit_sec ?? quiz.time_per_question ?? 20) * 1000,
          confidence,
        ),
      ),
    [seats, q, index, quiz.time_per_question, confidence],
  );
  const replies = autoAnswers.map((a, i) => (i === 0 && manual ? answer : a.ms <= ms ? a : null));
  const count = replies.filter(Boolean).length;
  const ranks = useMemo(
    () => finishRound(q, seats, replies, total),
    [q, seats, elapsed, answer, manual, total],
  );
  const due = boardDue(config.board, index, last) && q.question_type !== "feedback";
  const env = useMemo(
    () => (config.theme === "custom" ? config.custom : { theme: config.theme }),
    [config.theme, config.custom],
  );
  function begin(n: number) {
    setIndex(n);
    setPhase("question");
    stage(null);
    lock(null);
    control(player);
    clock(0);
    add(0);
    pause(false);
    skip(false);
    restart((v) => v + 1);
  }
  function reveal(cancel = false) {
    skip(cancel);
    pause(false);
    setPhase("reveal");
  }
  function next() {
    if (!skipped) players(seats.map((s) => ranks.find((r) => r.id === s.id)!));
    if (last) setPhase("final");
    else begin(index + 1);
  }
  function advance() {
    if (phase === "lobby") begin(0);
    else if (live) {
      if (inIntro) clock(reading);
      else reveal();
    } else if (phase === "reveal" && due && !skipped) setPhase("board");
    else if (phase === "final") {
      players(roster(seats.length));
      setPhase("lobby");
      setIndex(0);
      write("");
      clock(0);
      lock(null);
      stage(null);
    } else next();
  }
  function change(v: string) {
    if (v === "player" && live && !manual) {
      control(true);
    }
    screen(v);
  }
  const label =
    phase === "lobby"
      ? "Start rehearsal"
      : live
        ? inIntro
          ? "Open answers"
          : "Reveal answer"
        : phase === "final"
          ? "Back to lobby"
          : phase === "reveal" && due && !skipped
            ? "Top 5"
            : last
              ? "Finish game"
              : "Next question";
  useEffect(() => {
    if (!live || paused) return;
    let lastTime = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(),
        delta = now - lastTime;
      lastTime = now;
      clock((v) => v + delta);
    }, 100);
    return () => clearInterval(timer);
  }, [live, paused, replay]);
  useEffect(() => {
    if (ready && !paused && (left <= 0 || count === seats.length)) reveal();
  }, [ready, paused, left, count, seats.length]);
  useEffect(() => {
    if (!config.effects) return;
    if (phase === "reveal") playSound("reveal");
    if (phase === "board") playSound("standings");
    if (phase === "final") playSound("fanfare");
    if (ready) playSound("go");
  }, [phase, ready, config.effects]);
  useEffect(() => {
    if (config.effects && config.ticks && ready && !paused && seconds <= 5 && seconds > 0)
      playSound("tick");
  }, [seconds, ready, paused, config.effects, config.ticks]);
  useEffect(() => {
    if (!auto || !(phase === "reveal" || phase === "board")) return;
    const timer = setTimeout(advance, 8000);
    return () => clearTimeout(timer);
  }, [auto, phase, index, view]);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start" });
  }, [phase, index]);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        (e.target as HTMLElement)?.closest("input,textarea,select,button,a")
      )
        return;
      if (e.key === " " && !paused) {
        e.preventDefault();
        advance();
      }
      if (live && e.key.toLowerCase() === "p") pause((v) => !v);
      if (ready && e.key === "+") add((v) => v + 15000);
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  function submit(a: Omit<Attempt, "ms">) {
    if (!ready || paused || answer || pending || left <= 0) return;
    if (confidence) stage({ ...a, ms });
    else lock({ ...a, ms });
  }
  const controls = (
    <div className="practice-tools">
      {live && <button onClick={() => pause((v) => !v)}>{paused ? "Resume" : "Pause"}</button>}
      {ready && <button onClick={() => add((v) => v + 15000)}>+15s</button>}
      {live && <button onClick={() => reveal(true)}>Skip</button>}
      {phase === "reveal" && !skipped && <button onClick={() => begin(index)}>Retry round</button>}
      {phase === "reveal" && !skipped && (
        <button onClick={due ? next : () => setPhase("board")}>
          {due ? "Skip standings" : "Top 5"}
        </button>
      )}
      {phase !== "final" && (
        <button aria-pressed={auto} onClick={() => toggle((v) => !v)}>
          Auto {auto ? "on · 8s" : "off"}
        </button>
      )}
      <button className="practice-primary" disabled={paused} onClick={advance}>
        {label} →
      </button>
    </div>
  );
  return (
    <div className="practice" ref={ref}>
      <Environment id={quiz.id} value={env} />
      <div className="practice-tools">
        <b>REHEARSAL</b>
        {["host", "projector", "presenter", "player"].map((v, i) => (
          <button key={v} aria-pressed={view === v} onClick={() => change(v)}>
            {["Host", "Projector", "Remote", "Player"][i]}
          </button>
        ))}
        <button onClick={exit}>Exit rehearsal</button>
      </div>
      <p className="practice-note">
        Simulated players · Practice scores are estimates · No PIN, hosting credit or saved results
      </p>
      <div className={"live-world sig-game practice-stage " + (player || remote ? "narrow" : "")}>
        <div className="practice-heading">
          <LiveLogo />
          <EventMark id={quiz.id} value={env} />
          <span>{brand || quiz.title}</span>
        </div>
        {phase === "lobby" ? (
          <div className="practice-lobby">
            <h1>{quiz.title}</h1>
            <p>
              {slides.length} questions · {config.reading}s reading time{" "}
              {config.teamMode ? "· Two teams" : ""}
            </p>
            <label>
              Simulated players{" "}
              <select value={seats.length} onChange={(e) => players(roster(+e.target.value))}>
                {[6, 24, 100].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <div>
              {seats.slice(0, player ? 1 : 12).map((s) => (
                <div key={s.id}>
                  <PlayerAvatar size={70} avatarId={s.avatarId} />
                  <p>{s.nickname}</p>
                </div>
              ))}
            </div>
            {player
              ? "Play as Maya"
              : seats.length > 12
                ? "+" + (seats.length - 12) + " more"
                : null}
            {config.music && <audio controls autoPlay loop src="/bolt-live.mp3" />}
          </div>
        ) : phase === "final" ? (
          <>
            <IslandPodium players={rankPlayers(seats)} myId={player ? "0" : undefined} />
            {config.teamMode && (
              <p className="text-center">
                {[0, 1]
                  .map(
                    (i) =>
                      "Team " +
                      (i + 1) +
                      " · " +
                      seats.filter((_, j) => j % 2 === i).reduce((n, p) => n + p.score, 0),
                  )
                  .join("  /  ")}
              </p>
            )}
          </>
        ) : phase === "board" ? (
          <div className="practice-board">
            <h2>Top 5</h2>
            {ranks.slice(0, 5).map((s) => (
              <div key={s.id}>
                #{s.rank}
                <PlayerAvatar avatarId={s.avatarId} />
                <b>{s.nickname}</b>
                {s.score.toLocaleString()}
              </div>
            ))}
          </div>
        ) : phase === "reveal" ? (
          skipped ? (
            <h2>Question skipped · No points</h2>
          ) : (
            <>
              <h2>{q.text}</h2>
              {player && (
                <p className="text-center">
                  {answer
                    ? "Maya · " + (ranks.find((s) => s.id === "0")!.score - seats[0].score) + " pts"
                    : "Maya · " + (manual ? "No answer" : "Simulated answer")}
                </p>
              )}
              <PracticeReveal q={q} replies={replies} answer={answer} />
            </>
          )
        ) : (
          <>
            {q.section && <p>{q.section}</p>}
            <QuestionIntro
              key={replay}
              silent
              variant={player ? "player" : "host"}
              questionType={q.question_type}
              questionText={q.text}
              roundNumber={index + 1}
              totalRounds={slides.length}
              doublePoints={q.double_points}
              progress={timing.introProgress}
              paused={paused}
              showIntroGo={timing.showIntroGo}
              introCountdown={timing.introCountdown}
              active={ready}
              remainingSec={seconds}
              answerProgress={left / total}
            />
            {ready && (
              <>
                <p className="practice-count">
                  {count}/{seats.length} answered {paused && " · Paused"}
                </p>
                {player ? (
                  answer ? (
                    <h2>Answer locked · Maya</h2>
                  ) : pending ? (
                    <ConfidencePlayer
                      answerLabel="Answer selected"
                      remainingSec={seconds}
                      paused={paused}
                      onChangeAnswer={() => stage(null)}
                      confidenceStreak={seats[0].streak}
                      submitting={false}
                      onSubmitConfidence={(level) => {
                        lock({ ...pending, confidence: level, ms });
                        stage(null);
                      }}
                      roundNumber={index + 1}
                      totalRounds={slides.length}
                    />
                  ) : (
                    <QuestionView
                      silent={!config.effects}
                      key={replay}
                      question={q}
                      shuffledOptionIdx={q.options.map((_, i) => i)}
                      paused={paused}
                      remainingSec={seconds}
                      remainingMs={left}
                      totalMs={total}
                      roundNumber={index + 1}
                      totalRounds={slides.length}
                      streak={seats[0].streak}
                      onAnswer={(choice) => submit({ choice })}
                      onSubmitGeo={(lat, lng) => submit({ pin: { lat, lng } })}
                      onSubmitText={(text) => submit({ text })}
                      onSubmitNumber={(number) => submit({ number })}
                      onSubmitOrdering={(order) => submit({ order })}
                    />
                  )
                ) : (
                  !remote && (
                    <div className="round-options">
                      {q.image_url && (
                        <img
                          alt="Question"
                          className="mx-auto max-h-48"
                          src={q.image_url}
                          style={{
                            filter:
                              q.question_type === "image_reveal"
                                ? "blur(" +
                                  liveRevealBlur(ms, total, q.reveal_stages).blurPx +
                                  "px)"
                                : undefined,
                          }}
                        />
                      )}
                      {q.audio_url && <audio controls src={q.audio_url} />}
                      {getAnswerKind(q.question_type) === "choice" ? (
                        <Choices options={q.options} binary={q.question_type === "true_false"} />
                      ) : (
                        <p className="text-center">
                          {getQuestionType(q.question_type).description}
                        </p>
                      )}
                    </div>
                  )
                )}
              </>
            )}
          </>
        )}
        {remote && phase !== "final" && (
          <aside>
            Up next · {slides[phase === "lobby" ? 0 : index + 1]?.text ?? "Final podium"}
            <textarea
              placeholder="Private notes for this rehearsal"
              value={notes}
              onChange={(e) => write(e.target.value)}
            />
          </aside>
        )}
      </div>
      {controls}
    </div>
  );
}
function PracticeReveal({
  q,
  replies,
  answer,
}: {
  q: Slide;
  replies: (Attempt | null)[];
  answer: Attempt | null;
}) {
  const rows = replies.filter((a): a is Attempt => !!a);
  switch (getAnswerKind(q.question_type)) {
    case "choice": {
      const binary = q.question_type === "true_false",
        labels = binary ? ["True", "False"] : q.options;
      return (
        <Results
          binary={binary}
          labels={labels}
          counts={labels.map((_, i) => rows.filter((a) => a.choice === i).length)}
          answer={q.correct_index}
          total={rows.length}
        />
      );
    }
    case "number":
      return (
        <NumberReveal
          min={q.number_min ?? 0}
          max={q.number_max ?? 100}
          correct={q.correct_number ?? 0}
          options={q.options}
          guess={answer?.number}
        />
      );
    case "geo":
      return (
        <>
          <h2>{q.geo_region_label || [q.correct_lat, q.correct_lng].join(", ")}</h2>
          {q.correct_lat != null && q.correct_lng != null && (
            <MapPicker
              disabled
              height={250}
              center={[q.correct_lat, q.correct_lng]}
              correct={{ lat: q.correct_lat, lng: q.correct_lng }}
              guess={answer?.pin}
            />
          )}
        </>
      );
    case "order":
      return (
        <SortReveal>
          {q.options.map((s, i) => (
            <div className="practice-item" key={i}>
              {i + 1}. {s}
            </div>
          ))}
        </SortReveal>
      );
    case "text":
      return (
        <ResponseWall
          answer={q.question_type === "feedback" ? undefined : q.accepted_answers?.[0]}
          groups={groupResponses(
            rows.map((a) => ({ text_submission: a.text ?? null, is_correct: quality(q, a) === 1 })),
          )}
        />
      );
  }
}
