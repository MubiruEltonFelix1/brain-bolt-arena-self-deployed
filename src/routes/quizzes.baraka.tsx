import { createFileRoute, Link, useBlocker } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { HostShell } from "@/components/host-shell";
import { SlideRail } from "@/components/quiz/SlideRail";
import { MapPicker } from "@/components/MapPicker";
import { useHostStatus } from "@/hooks/use-host-status";
import { totalKey } from "@/hooks/use-baraka-total";
import { editBaraka } from "@/lib/api/baraka.functions";
import {
  type Question,
  type Edition,
  feature,
  question,
  kinds,
  sources,
  blankSlide,
  changeKind,
} from "@/lib/baraka";

export const Route = createFileRoute("/quizzes/baraka")({ component: Page });
function Page() {
  const { user, isAdmin, loading } = useHostStatus();
  return (
    <HostShell title="Quiz editor" path="/quizzes/baraka">
      {loading ? (
        <p>Checking access…</p>
      ) : user && isAdmin ? (
        <Studio key={user.id} owner={user.id} />
      ) : (
        <p className="p-8">Admin access required.</p>
      )}
    </HostShell>
  );
}
const btn =
  "rounded-xl border border-border px-3 py-2 text-sm font-bold hover:border-volt disabled:opacity-40";
const field = "block w-full mt-1 rounded-lg border border-border p-3 bg-background text-foreground";
function Studio({ owner }: { owner: string }) {
  const cache = useQueryClient();
  const [published, baseline] = useState<Edition>();
  const [draft, set] = useState<Edition>(),
    [index, go] = useState(0),
    [all, list] = useState(false),
    [note, say] = useState(""),
    [busy, wait] = useState(false),
    [dirty, mark] = useState(false);
  const storage = "baraka-draft-" + owner;
  useBlocker({
    shouldBlockFn: () => dirty && !confirm("Leave without saving this draft?"),
    enableBeforeUnload: dirty,
  });
  useEffect(() => {
    let cancelled = false;
    editBaraka({ data: null })
      .then((data) => {
        if (cancelled) return;
        baseline(data);
        set(data);
        try {
          const saved = JSON.parse(localStorage.getItem(storage) ?? "null");
          if (
            saved?.version === data.version &&
            Array.isArray(saved.questions) &&
            saved.questions.length
          ) {
            set(saved);
            say("Restored your saved draft on this device.");
          }
        } catch {}
      })
      .catch(() => say("Could not open this edition. Check your access and reload."));
    return () => {
      cancelled = true;
    };
  }, [storage]);
  if (!draft) return <p className="p-8">{note || "Loading slides…"}</p>;
  const { questions: qs, version } = draft;
  const changed = JSON.stringify(qs) !== JSON.stringify(published?.questions);
  const bad = qs.findIndex((q) => !question.safeParse(q).success);
  function jump(i: number) {
    go(i);
    requestAnimationFrame(() => {
      document.getElementById("rail-" + i)?.scrollIntoView({ block: "nearest", inline: "nearest" });
      document.getElementById("slide-" + i)?.scrollIntoView({ block: "nearest" });
    });
  }
  function replace(questions: Question[], active?: number) {
    set({ version, questions });
    mark(true);
    say("");
    if (active !== undefined) jump(active);
  }
  function insert(q: Question, i: number) {
    const copy = qs.slice();
    copy.splice(i, 0, q);
    replace(copy, i);
  }
  function move(i: number, j: number) {
    const copy = qs.slice();
    copy.splice(j, 0, ...copy.splice(i, 1));
    replace(copy, j);
  }
  async function publish() {
    if (
      !confirm(
        "Publish a new edition with a fresh leaderboard? Previous results will stay in their edition.",
      )
    )
      return;
    wait(true);
    try {
      const data = await editBaraka({ data: { questions: qs, version } });
      set(data);
      baseline(data);
      cache.setQueryData(totalKey, data.questions.length);
      mark(false);
      say("Published edition " + data.version);
      try {
        localStorage.removeItem(storage);
      } catch {}
    } catch {
      say(
        "Publish failed. Save your draft and check whether another admin published a newer edition.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <main className="max-w-6xl mx-auto p-4 space-y-5 pb-28">
      <Link className="text-sm text-volt" to="/dashboard">
        ← Library
      </Link>
      <div className="flex gap-3 flex-wrap items-center">
        <div className="flex-1 min-w-48">
          <p className="text-xs uppercase text-cyan-200">
            Spotlight · Edition {version} {dirty && " · Unsaved"}
          </p>
          <h1 className="font-bold text-xl">{feature.title}</h1>
        </div>
        {changed && (
          <button
            className={btn}
            disabled={busy}
            onClick={() => {
              if (!confirm("Discard this draft and return to the published edition?")) return;
              try {
                localStorage.removeItem(storage);
              } catch {}
              set(published);
              go(0);
              mark(false);
              say("Draft discarded.");
            }}
          >
            Discard draft
          </button>
        )}
        <button
          className={btn}
          disabled={busy}
          onClick={() => {
            try {
              localStorage.setItem(storage, JSON.stringify(draft));
              mark(false);
              say("Draft saved on this device.");
            } catch {
              say("Could not save to this browser.");
            }
          }}
        >
          Save draft
        </button>
        <button
          className="rounded-xl bg-volt text-black font-bold px-4 py-3 disabled:opacity-50"
          disabled={busy || !changed}
          onClick={() => (bad >= 0 ? jump(bad) : publish())}
        >
          {busy ? "Publishing…" : bad >= 0 ? "Review slide " + (bad + 1) : "Publish new edition"}
        </button>
      </div>
      {note && <p role="status">{note}</p>}
      <fieldset
        disabled={busy}
        className="grid min-w-0 gap-4 lg:grid-cols-[210px_minmax(0,1fr)] items-start"
      >
        <SlideRail
          questions={qs.map((q, i) => ({
            id: String(i),
            text: q.prompt,
            label: q.kind,
            options: q.options,
          }))}
          activeId={String(index)}
          listMode={all}
          setListMode={list}
          jumpToQuestion={(id) => jump(+id)}
          addQuestion={() => insert(blankSlide(), qs.length)}
          atLimit={qs.length >= 60}
        />
        <div className="min-w-0 space-y-4">
          {qs.map((q, i) =>
            !all && index !== i ? null : (
              <article
                key={i}
                id={"slide-" + i}
                onFocus={() => go(i)}
                className="studio-question scroll-mt-20 bg-card rounded-2xl border border-border p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="mr-auto">
                    Slide {i + 1} / {qs.length}
                  </strong>
                  <button className={btn} disabled={!i} onClick={() => move(i, i - 1)}>
                    Move up
                  </button>
                  <button
                    className={btn}
                    disabled={i === qs.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    Move down
                  </button>
                  <button
                    className={btn}
                    disabled={qs.length >= 60}
                    onClick={() => insert(structuredClone(q), i + 1)}
                  >
                    Duplicate
                  </button>
                  <button
                    className={btn + " text-rose-300"}
                    disabled={qs.length === 1}
                    onClick={() => {
                      if (confirm("Delete slide " + (i + 1) + " from this draft?"))
                        replace(
                          qs.filter((_, j) => j !== i),
                          Math.min(i, qs.length - 2),
                        );
                    }}
                  >
                    Delete
                  </button>
                </div>
                <Fields
                  q={q}
                  change={(patch) => replace(qs.map((v, j) => (j === i ? { ...q, ...patch } : v)))}
                />
                {!question.safeParse(q).success && (
                  <p className="text-amber-300 text-sm">
                    Complete the prompt and reveal fact, set 10–120 seconds and check the answers.
                    Choices must be unique.
                  </p>
                )}
              </article>
            ),
          )}
          {!all && (
            <div className="flex justify-between">
              <button className={btn} disabled={!index} onClick={() => jump(index - 1)}>
                ← Previous
              </button>
              <button
                className={btn}
                disabled={index === qs.length - 1}
                onClick={() => jump(index + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </div>
      </fieldset>
    </main>
  );
}
function Fields({ q, change }: { q: Question; change: (patch: Partial<Question>) => void }) {
  const pairs = q.kind === "Match",
    ordered = pairs || q.kind === "Put in order",
    multi = q.kind === "Pick two";
  const row = ordered ? q.key : q.options;
  function rows(next: string[], targets = q.targets) {
    if (ordered) change({ key: next, options: [...next.slice(1), next[0]], targets });
    else change({ options: next, key: q.key.filter((v) => next.includes(v)) });
  }
  function choice(i: number, value: string) {
    const next = row.map((v, j) => (i === j ? value : v));
    if (ordered) rows(next);
    else
      change({ options: next, key: q.key.map((v) => (v === row[i] ? value : v)).filter(Boolean) });
  }
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 text-sm">
        <label>
          Question type
          <select
            className={field}
            value={q.kind}
            onChange={(e) => {
              if (!q.key.some(Boolean) || confirm("Change type and reset the answer key?"))
                change(changeKind(q, e.target.value as Question["kind"]));
            }}
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Seconds
          <input
            className={field}
            type="number"
            min={10}
            max={120}
            value={q.seconds || ""}
            onChange={(e) => change({ seconds: +e.target.value })}
          />
        </label>
      </div>
      <textarea
        aria-label="Prompt"
        placeholder="Type your question"
        className={field + " text-center text-xl font-bold py-6"}
        maxLength={300}
        value={q.prompt}
        onChange={(e) => change({ prompt: e.target.value })}
      />
      {q.kind === "Map pin" ? (
        <>
          <p>Set the correct pin · 60 km radius</p>
          <MapPicker
            height={260}
            center={q.key.every(Boolean) ? [+q.key[0], +q.key[1]] : [0, 33]}
            zoom={5}
            correct={q.key.every(Boolean) ? { lat: +q.key[0], lng: +q.key[1] } : null}
            onPick={(lat, lng) => change({ key: [lat.toFixed(6), lng.toFixed(6)] })}
          />
          <div className="grid grid-cols-2 gap-2">
            {["Latitude", "Longitude"].map((k, i) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  step="any"
                  className={field}
                  value={q.key[i]}
                  onChange={(e) =>
                    change({ key: q.key.map((v, j) => (i === j ? e.target.value : v)) })
                  }
                />
              </label>
            ))}
          </div>
        </>
      ) : !row.length ? (
        <label className="block">
          Correct answer
          <input
            className={field}
            maxLength={36}
            inputMode={q.kind === "Number" ? "numeric" : "text"}
            value={q.key[0]}
            onChange={(e) => change({ key: [e.target.value] })}
          />
        </label>
      ) : (
        <>
          <p className="text-sm">
            {pairs
              ? "Pair each label with its correct answer."
              : ordered
                ? "Enter the correct order from top to bottom."
                : multi
                  ? "Select two correct answers."
                  : "Select the correct answer."}
          </p>
          <div className={"studio-answers grid gap-3 " + (!ordered ? "sm:grid-cols-2" : "")}>
            {row.map((v, i) => (
              <div key={i} className="flex items-center gap-2 border">
                {ordered ? (
                  <strong>{i + 1}</strong>
                ) : (
                  <input
                    aria-label={"Correct choice " + (i + 1)}
                    className="size-5 shrink-0 accent-volt"
                    type={multi ? "checkbox" : "radio"}
                    disabled={!v.trim() || (multi && q.key.length >= 2 && !q.key.includes(v))}
                    checked={q.key.includes(v)}
                    onChange={() =>
                      change({
                        key: multi
                          ? q.key.includes(v)
                            ? q.key.filter((x) => x !== v)
                            : [...q.key, v]
                          : [v],
                      })
                    }
                  />
                )}
                {pairs && (
                  <input
                    className="w-1/2 p-2 bg-black/20"
                    placeholder="Label"
                    aria-label={"Label " + (i + 1)}
                    value={q.targets?.[i] ?? ""}
                    onChange={(e) =>
                      change({ targets: q.targets?.map((x, j) => (i === j ? e.target.value : x)) })
                    }
                  />
                )}
                <input
                  className="flex-1 p-2 bg-black/20"
                  maxLength={100}
                  readOnly={q.kind === "True or false"}
                  placeholder={"Answer " + (i + 1)}
                  aria-label={"Answer " + (i + 1)}
                  value={v}
                  onChange={(e) => choice(i, e.target.value)}
                />
                {row.length > 2 && (
                  <button
                    aria-label={"Remove option " + (i + 1)}
                    onClick={() =>
                      rows(
                        row.filter((_, j) => i !== j),
                        q.targets?.filter((_, j) => i !== j),
                      )
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          {row.length < 6 && q.kind !== "True or false" && (
            <button
              className={btn}
              onClick={() => rows([...row, ""], pairs ? [...q.targets!, ""] : undefined)}
            >
              ＋ Add option
            </button>
          )}
        </>
      )}
      <label className="block">
        Reveal fact
        <textarea
          className={field}
          maxLength={500}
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
    </>
  );
}
