import { useState, lazy, Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { Mic, GraduationCap, Briefcase, Users, Trophy, Video, ChevronRight } from "lucide-react";
import { STARTER_TEMPLATES, starterQuestionToInsertRow } from "@/lib/quiz/templates";
import { SiteNav } from "../site-nav";
import { base } from "../hosting/model";
import { cover } from "@/lib/arena-discovery";
import { crew } from "./crew";
import "./product.css";
import "../hosting/hosting.css";
const Demo = lazy(() => import("../hosting/Rehearsal").then((m) => ({ default: m.Room })));
const audiences = [
  ["Trivia nights", "Get a crowd playing", Mic, 2],
  ["Education", "Check understanding", GraduationCap, 1],
  ["Company events", "Bring teams together", Briefcase, 0],
  ["Friends & family", "Play a quick round", Users, 0],
  ["Competitions", "Rehearse a matchday", Trophy, 3],
  ["Content creation", "Engage your audience", Video, 2],
] as const;
export function Guide() {
  const [role, set] = useState(0),
    [step, next] = useState(0);
  const template = STARTER_TEMPLATES[audiences[role][3]];
  const slides = template.questions.slice(0, 1).map((q, i) => ({
    ...starterQuestionToInsertRow(template.id, i, q),
    id: "sample-" + i,
    created_at: "",
    geo_region: null,
    geo_region_label: null,
    correct_lat: null,
    correct_lng: null,
    audio_url: null,
    reveal_stages: null,
  }));
  if (step === 2)
    return (
      <Suspense fallback={<p>Preparing rehearsal…</p>}>
        <Demo
          slides={slides}
          owner="practice"
          quiz={{
            id: template.id,
            title: template.name,
            time_per_question: template.timePerQuestion,
          }}
          config={{ ...base, music: false, auto: false }}
          exit={() => next(1)}
        />
      </Suspense>
    );
  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-4xl text-center px-4 pt-7 pb-28">
        <p className="text-volt font-bold text-xs tracking-widest">HOST SETUP · {step + 1} OF 2</p>
        <img
          className="mx-auto size-24 sm:size-32"
          src={"/crew/" + crew[role % 4] + ".webp"}
          alt=""
        />
        <h1 className="text-3xl sm:text-5xl tracking-tight font-extrabold">
          {step ? "Your first game is ready." : "What brings you to BrainBolt?"}
        </h1>
        <p className="text-white/70 my-4">
          {step
            ? "Suggested for " +
              audiences[role][0].toLowerCase() +
              ". Practice one question with simulated players."
            : "Pick your main use to get a practice round."}
        </p>
        {step === 0 ? (
          <>
            <div className="grid sm:grid-cols-2 gap-3 my-6">
              {audiences.map(([name, desc, I], i) => (
                <button
                  key={name}
                  aria-pressed={role === i}
                  onClick={() => set(i)}
                  className="flex gap-4 rounded-xl border items-center p-4 text-left bg-card aria-pressed:border-volt aria-pressed:bg-volt/10"
                >
                  <I className="text-volt" />
                  <span className="font-bold">
                    {name}
                    <small className="hidden sm:block text-white/65">{desc}</small>
                  </span>
                  <ChevronRight className="ml-auto" />
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <Link to="/hosting" search={{}}>
                Skip setup
              </Link>
              <button className="bb-go" style={{ width: "auto" }} onClick={() => next(1)}>
                Continue →
              </button>
            </div>
          </>
        ) : (
          <>
            <section
              className="hub-cover text-left"
              style={{
                backgroundImage:
                  "linear-gradient(90deg,#060616ef,#06061677),url(" +
                  cover(template.id, template.name) +
                  ")",
              }}
            >
              <h2>{template.name}</h2>
              <button className="bb-go" onClick={() => next(2)}>
                Start walkthrough →
              </button>
            </section>
            <div className="flex justify-between gap-4 items-center">
              <button onClick={() => next(0)}>← Back</button>
              <Link to="/hosting" search={{ starter: template.id }}>
                Use this template →
              </Link>
              <Link to="/hosting" search={{}}>
                Other quizzes
              </Link>
            </div>
          </>
        )}
      </main>
    </>
  );
}
