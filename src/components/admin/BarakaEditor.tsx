import { useState } from "react";
import { editBaraka } from "@/lib/api/baraka.functions";
import { question, sources, type Edition, type Question } from "@/lib/baraka";
export function BarakaEditor() {
  const [draft, set] = useState<Edition>(),
    [i, go] = useState(0),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  const q = draft?.questions[i];
  async function load(data: Edition | null) {
    wait(true);
    say("");
    try {
      set(await editBaraka({ data }));
      say(data ? "New edition published." : "");
    } catch {
      say(
        "Unable to load or publish. Check admin access and reload the latest edition before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  function change(p: Partial<Question>) {
    if (draft)
      set({ ...draft, questions: draft.questions.map((v, j) => (j === i ? { ...v, ...p } : v)) });
    say("");
  }
  const bad = draft?.questions.findIndex((v) => !question.safeParse(v).success) ?? -1;
  const field = "block w-full mt-1 rounded-lg bg-background text-foreground p-3 border";
  return (
    <section className="rounded-xl border p-4 mb-6 space-y-3">
      <h2 className="text-xl font-bold">Joshua Baraka · Spotlight</h2>
      <button
        className="text-volt font-bold"
        disabled={busy}
        onClick={() => {
          if (!draft || confirm("Discard any unsaved changes?")) load(null);
        }}
      >
        {draft ? "Reload edition " + draft.version : "Edit fan challenge"}
      </button>
      {draft && q && (
        <fieldset className="space-y-3" disabled={busy}>
          <div className="flex gap-2 flex-wrap">
            {draft.questions.map((v, j) => (
              <button
                key={j}
                className={"size-10 border rounded " + (j === i ? "bg-volt text-black" : "")}
                onClick={() => go(j)}
              >
                {j + 1}
              </button>
            ))}
          </div>
          <p>
            {q.kind} · Question {i + 1} of 15
          </p>
          <label className="block">
            Prompt
            <textarea
              className={field}
              value={q.prompt}
              onChange={(e) => change({ prompt: e.target.value })}
            />
          </label>
          <label className="block">
            Time limit in seconds (10–120)
            <input
              className={field}
              type="number"
              value={q.seconds || ""}
              onChange={(e) => change({ seconds: +e.target.value })}
            />
          </label>
          {(["targets", "options", "key"] as const).map(
            (k) =>
              q[k]?.length !== 0 &&
              q[k] && (
                <label className="block" key={k}>
                  {k === "targets"
                    ? "Fixed match labels"
                    : k === "options"
                      ? "Choices in starting order"
                      : q.kind === "Map pin"
                        ? "Latitude then longitude · 60 km radius"
                        : "Correct answers in order"}{" "}
                  · one per line
                  <textarea
                    className={field}
                    rows={q[k].length}
                    value={q[k].join("\n")}
                    onChange={(e) => change({ [k]: e.target.value.split("\n") })}
                  />
                </label>
              ),
          )}
          <label className="block">
            Reveal fact
            <textarea
              className={field}
              value={q.fact}
              onChange={(e) => change({ fact: e.target.value })}
            />
          </label>
          <label className="block">
            Source
            <select
              className={field}
              value={q.source}
              onChange={(e) => change({ source: +e.target.value })}
            >
              {sources.map(([name], j) => (
                <option value={j} key={j}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {bad >= 0 && (
            <p role="alert">
              Check question {bad + 1}. Fill all fields, use distinct choices and match the answer
              exactly to a choice.
            </p>
          )}
          <p>Publishing starts a new leaderboard. Previous scores stay in their edition.</p>
          <button
            className="rounded-lg bg-volt text-black font-bold p-3 disabled:opacity-50"
            disabled={bad >= 0}
            onClick={() => {
              if (confirm("Publish these questions and start a new leaderboard?")) load(draft);
            }}
          >
            Publish new edition
          </button>
        </fieldset>
      )}
      <p role="status">{note}</p>
    </section>
  );
}
