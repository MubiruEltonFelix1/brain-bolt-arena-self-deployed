import { useState, useCallback, useEffect } from "react";
import { Play, SlidersHorizontal, CheckCircle2, RefreshCw } from "lucide-react";
import { lab } from "@/lib/api/lab.functions";
import {
  models,
  keys,
  tasks,
  taskKeys,
  price,
  reserve,
  outputLimit,
  quizFormat,
  isGpt,
  bytes,
  type Status,
  type Result,
  type Model,
  type Task,
  type RequestData,
  type Run,
} from "@/lib/ai/lab";

const money = (v: number) => "$" + (v / 1e6).toFixed(v % 10000 === 0 ? 2 : 6);
const panel = "rounded-2xl border border-white/10 bg-white/[.035] p-4 sm:p-5";
const chip =
  "inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition disabled:opacity-40 ";
const idle = chip + "border-white/10 hover:bg-white/5";
const active = chip + "border-volt/60 bg-volt/10 text-volt";
const muted = "text-xs text-muted-foreground leading-relaxed";
const toggle = (a: Model[], m: Model) => (a.includes(m) ? a.filter((k) => k !== m) : [...a, m]);

export function AiLab() {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [task, setTask] = useState<Task>("quiz");
  const [prompt, setPrompt] = useState<string>(tasks.quiz[1]);
  const [limit, setLimit] = useState<Run["limit"]>("auto");
  const [selected, select] = useState<Model[]>(["lite", "oss20"]);
  const [access, setAccess] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>([]);
  const [disabled, disable] = useState<Model[]>([]);
  const [cap, setCap] = useState("25");
  const send = useCallback(async (data: RequestData, initial = false) => {
    setBusy(data.action);
    setMessage("");
    if (data.action === "run") setResults([]);
    try {
      const r = await lab({ data });
      if (r.error) setMessage(r.error);
      if (r.status) {
        const s = r.status;
        setStatus(s);
        disable(s.disabled);
        setCap(String(s.cap / 1e6));
        select((current) =>
          (initial ? (s.profiles.quiz ?? current) : current).filter((m) => !s.disabled.includes(m)),
        );
        if (data.action === "settings") setMessage("Shared Lab settings saved.");
      }
      if (r.results) setResults(r.results);
      if (r.access) setAccess(r.access);
    } catch {
      setMessage("Could not reach the Lab. Refresh to check the budget before retrying.");
    } finally {
      setBusy("");
    }
  }, []);
  useEffect(() => {
    void send({ action: "status" }, true);
  }, [send]);
  const refresh = (
    <button className={idle} disabled={!!busy} onClick={() => send({ action: "status" })}>
      <RefreshCw size={14} />
      Refresh
    </button>
  );
  if (!status)
    return (
      <div role="status">
        {message || "Loading experiment budget…"} {refresh}
      </div>
    );
  const remaining = Math.max(0, status.cap - status.used);
  const hold = selected.reduce((n, m) => n + reserve(m, limit), 0);
  const estimate = selected.reduce(
    (n, m) => n + price(m, Math.ceil(bytes(prompt) / 4), outputLimit(m, limit)),
    0,
  );
  const blocked = status.paused
    ? "AI paused"
    : !selected.length
      ? "Choose a model"
      : !prompt.trim() || bytes(prompt) > 4000
        ? "Check prompt"
        : hold > remaining
          ? "Insufficient budget"
          : "";
  function changeTask(t: Task) {
    setTask(t);
    setPrompt(tasks[t][1]);
    setResults([]);
    select((status?.profiles[t] ?? selected).filter((m) => !status?.disabled.includes(m)));
  }
  return (
    <fieldset disabled={!!busy} className="min-w-0 space-y-5">
      <div className={panel + " bg-gradient-to-r from-volt/[.08] to-transparent"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-volt">Shared experiment budget</p>
            <strong className="text-3xl tabular-nums">{money(remaining)}</strong>{" "}
            <span className={muted}>left of {money(status.cap)}</span>
          </div>
          {refresh}
        </div>
        <div className="my-3 h-1.5 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-volt"
            style={{ width: Math.min(100, (status.used / Math.max(status.cap, 1)) * 100) + "%" }}
          />
        </div>
        <p className={muted}>
          {money(status.used - status.held)} estimated spend · {money(status.held)} on hold · No
          reset. The planned $225 for production shares the same AWS credits.
        </p>
      </div>
      {message && (
        <p role="status" className={panel}>
          {message}
        </p>
      )}
      <div className={panel + " space-y-4"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-lg">Compare models</h3>
          <button className={idle} onClick={() => send({ action: "access" })}>
            {busy === "access" ? "Checking…" : "Check AWS access"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {taskKeys.map((t) => (
            <button
              key={t}
              aria-pressed={task === t}
              className={task === t ? active : idle}
              onClick={() => changeTask(t)}
            >
              {tasks[t][0]}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Experiment prompt"
          className="w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm leading-6 focus:border-volt"
          rows={4}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setResults([]);
          }}
        />
        <p className={muted}>
          {bytes(prompt)} / 4,000 bytes · Sent to AWS on run. Use sample data only. The Lab stores
          metrics without prompts or replies.
        </p>
        <p className="text-sm font-semibold">
          Choose up to three{" "}
          <span className={muted}> · USD per million input / output tokens · us-east-1</span>
        </p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {keys.map((m) => {
            const [name, id, i, o] = models[m],
              on = selected.includes(m);
            return (
              <button
                key={m}
                title={id}
                aria-pressed={on}
                disabled={status.disabled.includes(m) || (!on && selected.length >= 3)}
                className={(on ? active : idle) + " flex-col !items-start !gap-1 !p-4"}
                onClick={() => {
                  select(toggle(selected, m));
                  setResults([]);
                }}
              >
                <span className="flex items-center gap-2">
                  {name}
                  {on && <CheckCircle2 size={15} />}
                </span>
                <span className={muted}>
                  ${i} / ${o}{" "}
                  {status.disabled.includes(m) ? " · Disabled" : access[m] && " · " + access[m]}
                </span>
              </button>
            );
          })}
        </div>
        {Object.keys(access).length > 0 && (
          <p className={muted}>
            AWS catalog status only. Unknown can indicate missing catalog permissions. Invocation
            requires separate access.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label className={muted}>
            Output limit{" "}
            <select
              className="rounded-lg bg-card p-2 text-foreground"
              value={limit}
              onChange={(e) => {
                setLimit(
                  e.target.value === "auto" ? "auto" : (Number(e.target.value) as Run["limit"]),
                );
                setResults([]);
              }}
            >
              <option value="auto">Auto · by model</option>
              {[256, 512, 1024, 2048].map((n) => (
                <option key={n} value={n}>
                  {n} tokens
                </option>
              ))}
            </select>
          </label>
          <div className="sm:ml-auto">
            <b className="text-sm">~{money(estimate)}</b>
            <p className={muted}>Temporary hold {money(hold)}</p>
          </div>
          <button
            className={chip + " bg-volt text-black"}
            disabled={!!blocked}
            onClick={() =>
              send({
                action: "run",
                selection: selected,
                task,
                prompt,
                batch: crypto.randomUUID(),
                revision: status.revision,
                limit,
              })
            }
          >
            <Play size={15} />
            {busy === "run" ? "Comparing…" : blocked || "Run comparison"}
          </button>
        </div>
        <p className={muted}>
          {selected.some(isGpt) && "GPT-OSS reasoning counts toward the output limit. "}
          {limit === "auto" && "Auto allows 2,048 tokens for GPT-OSS and 512 for other models. "}
          Estimates assume four bytes per input token and the full output limit. Holds cover 8,192
          input tokens plus output and remain if usage is unknown.
        </p>
      </div>
      {!!results.length && (
        <section
          aria-live="polite"
          className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))]"
        >
          {results.map((r) => (
            <article key={r.model} className={panel + " min-w-0 space-y-2"}>
              <h3 className="font-bold">{models[r.model][0]}</h3>
              <p className="text-sm text-volt">
                {r.outcome} · {r.grade}
              </p>
              <p className={muted}>
                {r.latency} ms · {r.input ?? "?"} in / {r.output ?? "?"} out ·{" "}
                {r.cost === null ? "Held" : money(r.cost)}
              </p>
              {r.outcome === "Truncated" && (
                <p className="text-sm text-amber-300">
                  Output limit reached.{" "}
                  {outputLimit(r.model, limit) < 2048
                    ? "Select 2,048 tokens and run again."
                    : "Try a shorter task or request a more concise answer."}
                </p>
              )}
              {r.grade.startsWith("Invalid") && (
                <p className="text-sm text-amber-300">{quizFormat(r.text).detail}</p>
              )}
              <div className="whitespace-pre-wrap break-words text-sm leading-6">
                {r.grade === "Valid JSON in Markdown" ? quizFormat(r.text).json : r.text}
              </div>
            </article>
          ))}
        </section>
      )}
      <details className={panel}>
        <summary className="cursor-pointer font-semibold">
          <SlidersHorizontal className="inline mr-2" size={16} />
          Shared Lab settings
        </summary>
        <p className={muted + " my-3"}>
          Save the current model selection for {tasks[task][0]} and update shared limits. Production
          routing stays unchanged. Set the ceiling to zero to pause comparisons.
        </p>
        <label>
          Ceiling ($0–25){" "}
          <input
            type="number"
            min="0"
            max="25"
            step=".01"
            className="rounded-lg bg-black/30 p-2"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
          />
        </label>
        <div className="my-4 flex flex-wrap gap-4">
          {keys.map((m) => (
            <label className="text-sm" key={m}>
              <input
                type="checkbox"
                checked={!disabled.includes(m)}
                onChange={() => disable(toggle(disabled, m))}
              />{" "}
              {models[m][0]}
            </label>
          ))}
        </div>
        <button
          className={idle}
          disabled={!cap || Number(cap) < 0 || Number(cap) > 25}
          onClick={() => {
            const saved = selected.filter((m) => !disabled.includes(m));
            void send({
              action: "settings",
              revision: status.revision,
              cap: Math.round(Number(cap) * 1e6),
              disabled,
              profiles: saved.length ? { ...status.profiles, [task]: saved } : status.profiles,
            });
          }}
        >
          Save settings
        </button>
      </details>
      <div className={panel}>
        <h3 className="font-semibold">Model performance</h3>
        {!status.stats.length && (
          <p className={muted}>Run a comparison to see completion rates, latency and costs.</p>
        )}
        {status.stats.map((s) => (
          <div
            key={s.model}
            className="flex flex-wrap justify-between gap-2 border-b border-white/10 py-3 text-sm"
          >
            <b>{models[s.model][0]}</b>
            <span>
              {s.successes}/{s.tests} completed · {s.ms ?? "—"} ms avg · {money(s.spend)} incl.
              holds
            </span>
          </div>
        ))}
        <details className="mt-4">
          <summary className="cursor-pointer">Recent tests ({status.recent.length})</summary>
          {status.recent.map((r) => (
            <p key={r.batch + r.model} className={muted + " mt-2"}>
              {new Date(r.started).toLocaleString()} · {tasks[r.task][0]} · {models[r.model][0]} ·{" "}
              {r.outcome} · {r.grade} · {r.latency} ms ·{" "}
              {r.cost === null ? money(r.reserved) + " held" : money(r.cost)}
            </p>
          ))}
        </details>
      </div>
    </fieldset>
  );
}
