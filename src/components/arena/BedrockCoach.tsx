import { useBoltProfile } from "./use-bolt-profile";
import { defaults, focuses, coachingContext, type Preferences } from "@/lib/ai/bolt-profile";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Zap,
  ArrowUp,
  SlidersHorizontal,
  Target,
  Lightbulb,
  Compass,
  LoaderCircle,
  Check,
  X,
} from "lucide-react";
import { scenes, suggestions, type Scene } from "@/lib/ai/bolt-actions";
import { Link } from "@tanstack/react-router";
import { authSearch } from "@/lib/return-intent";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { balance, credits, idle, styles, readMemory, type Memory } from "@/lib/ai/bolt-memory";
import { getCoachUsage, askCompanion } from "@/lib/api/companion.functions";
import type { CoachInput, CoachReply } from "@/lib/ai/companion";
import { useAuthUser } from "@/hooks/use-auth-user";
import type { Card } from "@/lib/bolt-coach";

const errors = {
  configuration: "Bolt is unavailable right now. Please try again later.",
  limit: "Bolt is cooling down. Check the timer before asking again.",
  paused: "AI coaching is paused. You can still use the practice tools.",
  invalid: "Bolt couldn’t format this answer. Please try again.",
  unavailable: "Bolt couldn’t respond. Please try again later.",
};
const button =
  "rounded-xl min-h-11 px-3 font-semibold bg-cyan-200/10 text-cyan-100 hover:bg-cyan-200/20 disabled:opacity-50";
type Props = { card?: Card; topic: string; summary?: string; scene?: Scene; returnTo?: string };
export function BedrockCoach(props: Props) {
  const { user } = useAuthUser();
  if (!user || user.is_anonymous)
    return (
      <Link
        to="/auth"
        search={authSearch(props.returnTo ?? "/arena?tab=me")}
        className="inline-flex items-center gap-2 min-h-11 text-volt font-bold"
      >
        <Zap size={17} />
        Sign in for Bolt AI
      </Link>
    );
  return <Conversation key={user.id + props.topic} owner={user.id} {...props} />;
}

function Conversation({
  owner,
  card,
  topic,
  summary,
  scene = card ? "review" : "arena",
}: Props & { owner: string }) {
  const [open, setOpen] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const client = useQueryClient();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<CoachReply>();
  const [choice, choose] = useState<number>();
  const [message, write] = useState("");
  const [last, setLast] = useState("");
  const storage = "bolt.memory." + owner;
  const [now, tick] = useState(Date.now);
  const [memory, remember] = useState<Memory>(() => {
    try {
      return readMemory(sessionStorage.getItem(storage), Date.now());
    } catch {
      return readMemory(null, 0);
    }
  });
  const save = useCallback(
    (m: Memory) => {
      remember(m);
      try {
        if (m.time) sessionStorage.setItem(storage, JSON.stringify(m));
        else sessionStorage.removeItem(storage);
      } catch {
        /* keep in React state */
      }
    },
    [storage],
  );
  const usageKey = ["bolt-wallet", owner];
  const usage = useQuery({
    queryKey: usageKey,
    queryFn: () => getCoachUsage(),
    enabled: open,
    staleTime: 0,
    retry: 1,
  });
  const { profile, mutation } = useBoltProfile(owner, open);
  const saved = profile.isError || profile.isFetching ? null : profile.data;
  const [changes, edit] = useState<Partial<Preferences>>({});
  const [notice, notify] = useState("");
  const style = memory.time ? memory.style : (saved?.style ?? defaults.style);
  const draft = { ...(saved ?? defaults), style, ...changes };
  const saving = mutation.isPending;
  const wallet = balance(usage.data ?? [], now);
  const blocked = busy || saving || profile.isFetching || wallet.wait > 0;
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open]);
  const clear = useCallback(() => {
    save(readMemory(null, 0));
    setAnswer(undefined);
    setLast("");
    write("");
    setError("");
    choose(undefined);
    client.removeQueries({ queryKey: ["bolt-coach", owner] });
  }, [client, owner, save]);
  useEffect(() => {
    if (memory.time && now - memory.time >= idle && !busy) clear();
  }, [now, memory.time, busy, clear]);
  function persist(next: Preferences | null) {
    notify("");
    mutation.mutate(next, {
      onSuccess: () => {
        if (!next || (saved?.use_results && !next.use_results)) clear();
        else save({ ...memory, style: next.style, time: Date.now() });
        edit({});
        notify(
          next ? "Preferences saved to your account." : "Saved preferences and this chat cleared.",
        );
      },
    });
  }
  const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  async function send(mode: CoachInput["mode"], prompt = message.trim()) {
    if (lock.current || blocked) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const input: CoachInput = {
      mode,
      topic: topic.trim().slice(0, 400),
      key: card?.answer.trim().slice(0, 500),
      summary: coachingContext(saved ?? defaults, summary, scene === "warmup"),
    };
    const context = Date.now() - memory.time < idle ? memory : readMemory(null, 0);
    input.style = context.time ? context.style : (saved?.style ?? defaults.style);
    if (mode === "chat") input.message = prompt;
    if (mode === "chat" || mode === "practice") input.history = context.turns;
    try {
      const response = await client.fetchQuery({
        queryKey: ["bolt-coach", owner, input],
        staleTime: mode === "explain" || mode === "plan" ? 300000 : 0,
        gcTime: 300000,
        retry: false,
        queryFn: async () => {
          const result = await askCompanion({ data: input });
          if ("error" in result) throw new Error(errors[result.error]);
          return result.answer;
        },
      });
      const player =
        input.message ??
        (mode === "practice" ? "Practice " : mode === "plan" ? "Study plan " : "Explain ") +
          input.topic;
      const bolt = "reply" in response ? response.reply : response.question;
      save({
        ...context,
        style: input.style,
        time: Date.now(),
        turns: [...context.turns, { player: player.slice(0, 400), bolt: bolt.slice(0, 900) }].slice(
          -4,
        ),
      });
      setAnswer(response);
      choose(undefined);
      setLast(player);
      if (mode === "chat" && prompt === message.trim()) write("");
    } catch (err) {
      setError(
        err instanceof Error && Object.values(errors).includes(err.message)
          ? err.message
          : errors.unavailable,
      );
    } finally {
      await usage.refetch();
      tick(Date.now());
      lock.current = false;
      setBusy(false);
    }
  }
  const [label, heading, primary] = scenes[scene];
  const practice = answer && "choices" in answer ? answer : null;
  const result = practice
    ? choice === undefined
      ? "start"
      : choice === practice.correct
        ? "right"
        : "wrong"
    : answer
      ? "reply"
      : "start";
  const prompts = suggestions(scene, result);
  const pending = !!practice && choice === undefined;
  useEffect(() => {
    if (!open || !scroll.current) return;
    const body = scroll.current;
    const latest = body.querySelector<HTMLElement>("[data-latest]");
    body.scrollTop =
      busy || error || choice !== undefined
        ? body.scrollHeight
        : latest
          ? latest.getBoundingClientRect().top -
            body.getBoundingClientRect().top +
            body.scrollTop -
            16
          : 0;
  }, [open, answer, choice, busy, error]);
  function toggle(next: boolean) {
    if (next) {
      edit({});
      notify("");
      tick(Date.now());
      try {
        const stored = readMemory(sessionStorage.getItem(storage), Date.now());
        if (!busy && stored.time !== memory.time) {
          remember(stored);
          setAnswer(undefined);
          choose(undefined);
          setLast("");
          write("");
          setError("");
        }
      } catch {
        /* storage optional */
      }
    }
    setOpen(next);
  }
  return (
    <Sheet open={open} onOpenChange={toggle}>
      <SheetTrigger className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-volt/25 bg-volt/10 px-3 py-2 font-bold text-volt hover:bg-volt/20">
        <Zap fill="currentColor" size={17} />
        {card ? "Ask Bolt to explain" : scene === "warmup" ? "Warm up with Bolt AI" : "Ask Bolt AI"}
      </SheetTrigger>
      <SheetContent
        className="flex h-dvh w-full sm:max-w-[470px] flex-col gap-0 border-white/10 bg-[#08121d] p-0 text-white text-sm text-left"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          scroll.current?.focus();
        }}
      >
        <header className="border-b border-white/10 bg-gradient-to-br from-[#173946] via-[#102332] to-[#111a30] p-5">
          <div className="flex items-center gap-3 pr-6">
            <img src="/crew/000.webp" alt="" className="size-12 rounded-2xl bg-volt/15" />
            <div>
              <SheetTitle className="text-white font-display uppercase italic text-2xl">
                Bolt <span className="text-volt">AI</span>
              </SheetTitle>
              <p className="text-xs text-cyan-100">{label}</p>
            </div>
            <span className="ml-auto flex items-center gap-1 rounded-full bg-black/25 px-3 py-2 text-volt text-xs font-bold">
              <Zap size={14} />
              {usage.data ? wallet.left + "/" + credits + " credits" : "Credits"}
            </span>
          </div>
          <SheetDescription className="mt-4 line-clamp-2 break-words font-semibold text-white/90">
            {topic}
          </SheetDescription>
        </header>
        <div
          ref={scroll}
          tabIndex={-1}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4 outline-none [overflow-wrap:anywhere]"
        >
          {saved && (
            <div className="flex flex-wrap gap-2 text-xs text-cyan-100">
              <span>
                {saved.focus} · {style}
              </span>
              {saved.use_results && summary && (
                <details>
                  <summary className="cursor-pointer">Results in use</summary>
                  <p className="py-2 text-slate-300">{summary}</p>
                </details>
              )}
            </div>
          )}
          {memory.turns.length > Number(!!answer) && (
            <details className="text-xs text-white/70">
              <summary className="cursor-pointer py-2">Earlier in this tab</summary>
              {memory.turns.slice(0, answer ? -1 : undefined).map((t, i) => (
                <div key={i} className="mt-2 space-y-2 p-3 bg-white/5 rounded-xl">
                  <b className="text-cyan-100">{t.player}</b>
                  <p>{t.bolt}</p>
                </div>
              ))}
            </details>
          )}
          {!answer && !busy && (
            <div className="pt-2">
              <h3 className="font-bold text-2xl tracking-tight">{heading}</h3>
              <p className="mt-2 leading-relaxed text-slate-300">
                {card
                  ? "Use the revealed answer to explore the idea behind it."
                  : scene === "warmup"
                    ? "Try an original practice question before the timer starts. Your score stays untouched."
                    : "Start with your suggested quiz or ask a study question below."}
              </p>
            </div>
          )}
          {answer && (
            <div data-latest aria-live="polite" className="space-y-4 leading-relaxed">
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-cyan-200/15 px-4 py-3">
                {last}
              </p>
              <div className="rounded-2xl rounded-tl-sm bg-white/[.06] p-4 space-y-3">
                <strong className="flex gap-2 items-center text-volt">
                  <Zap size={15} /> Bolt AI
                </strong>
                {"reply" in answer ? (
                  <p className="whitespace-pre-line">{answer.reply}</p>
                ) : (
                  <>
                    <p className="font-bold">{answer.question}</p>
                    {answer.choices.map((option, i) => (
                      <button
                        key={i}
                        className={
                          button +
                          " flex items-center gap-3 w-full text-left py-2 disabled:opacity-100! " +
                          (choice !== undefined && i === answer.correct
                            ? "ring-2 ring-volt"
                            : choice === i
                              ? "ring-2 ring-rose-400"
                              : "")
                        }
                        disabled={choice !== undefined || busy}
                        onClick={() => {
                          choose(i);
                          const turns = memory.turns.map((t, j) =>
                            j === memory.turns.length - 1
                              ? {
                                  ...t,
                                  bolt: (
                                    t.bolt +
                                    " — " +
                                    answer.choices[answer.correct] +
                                    ". " +
                                    answer.explanation
                                  ).slice(0, 900),
                                  player:
                                    (i === answer.correct
                                      ? "Solved practice. "
                                      : "Missed practice. ") + t.player.slice(0, 365),
                                }
                              : t,
                          );
                          save({ ...memory, turns, time: Date.now() });
                        }}
                      >
                        <span className="text-volt">
                          {choice !== undefined && i === answer.correct ? (
                            <Check size={16} />
                          ) : choice === i ? (
                            <X size={16} />
                          ) : (
                            "ABCD"[i]
                          )}
                        </span>
                        {option}
                      </button>
                    ))}
                    {choice !== undefined && (
                      <p>
                        {choice === answer.correct
                          ? "Correct!"
                          : "Answer — " + answer.choices[answer.correct] + ". "}{" "}
                        {answer.explanation}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {answer && !pending && !busy && (
            <div className="flex flex-wrap gap-2 items-center text-xs">
              <span className="text-slate-300">Next reply</span>
              {(["Simpler", "More detail", "Harder"] as const).map((option) => (
                <button
                  key={option}
                  aria-pressed={style === option}
                  className="rounded-full bg-white/5 aria-pressed:bg-volt/15 aria-pressed:text-volt min-h-10 px-3"
                  disabled={saving}
                  onClick={() => {
                    save({
                      ...memory,
                      style: style === option ? "Balanced" : option,
                      time: Date.now(),
                    });
                    notify("");
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="text-amber-200">
              {error}
            </p>
          )}
          {busy ? (
            <p role="status" className="flex gap-2 text-volt">
              <LoaderCircle size={18} className="animate-spin" />
              Bolt is thinking…
            </p>
          ) : (
            !pending && (
              <>
                <div className="grid gap-2">
                  {!practice && (
                    <button
                      className={button + " flex items-center gap-3 py-3 text-left"}
                      disabled={blocked}
                      onClick={() => send(card ? "explain" : "plan")}
                    >
                      {card ? <Lightbulb size={19} /> : <Compass size={19} />}
                      {primary}
                    </button>
                  )}
                  <button
                    className={button + " flex items-center gap-3 py-3 text-left"}
                    disabled={blocked}
                    onClick={() => send("practice")}
                  >
                    <Target size={19} />
                    {practice
                      ? "Another question"
                      : card
                        ? "Try a similar question"
                        : "Practice with AI"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {prompts.map(([title, prompt]) => (
                    <button
                      key={title}
                      disabled={blocked}
                      onClick={() => send("chat", prompt)}
                      className="rounded-full border border-white/20 px-3 min-h-10 text-xs hover:border-volt disabled:opacity-50"
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </>
            )
          )}
          <p className="text-xs leading-relaxed text-slate-400">
            Bolt AI can make mistakes. Avoid sharing personal information. Replies use{" "}
            {card ? "the revealed question and answer" : "your topic"}, recent messages
            {saved?.use_results && summary ? " and your result summary" : ""}.
          </p>
        </div>
        <footer className="border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
          <details className="text-xs max-h-[40dvh] overflow-y-auto overscroll-contain">
            <summary className="cursor-pointer flex items-center gap-2 text-slate-300">
              <SlidersHorizontal size={15} />
              {style} · Memory {memory.turns.length}/4{" "}
              <span className="ml-auto tabular-nums text-volt">
                {wallet.wait
                  ? "Ready in " + clock(wallet.wait)
                  : wallet.refill
                    ? "Next credit in " + clock(Math.ceil((wallet.refill - now) / 1000))
                    : "12 per hour"}
              </span>
            </summary>
            <div role="group" aria-label="Coaching style" className="mt-3 flex flex-wrap gap-1">
              {styles.map((style) => (
                <button
                  className="px-3 min-h-10 rounded-full bg-white/10 aria-pressed:bg-volt aria-pressed:text-black"
                  key={style}
                  disabled={busy || saving}
                  aria-pressed={draft.style === style}
                  onClick={() => {
                    save({ ...memory, style, time: Date.now() });
                    notify("");
                  }}
                >
                  {style}
                </button>
              ))}
            </div>
            <div className="flex justify-between items-center">
              <span>Chat expires after 15 min idle</span>
              <button
                className="text-cyan-200 min-h-10"
                disabled={busy || saving}
                onClick={() => {
                  clear();
                  notify("Chat cleared. Account preferences are unchanged.");
                }}
              >
                Clear memory
              </button>
            </div>
            <fieldset
              disabled={busy || saving || profile.isFetching}
              className="space-y-3 border-t border-white/10 pt-3"
            >
              <legend className="font-semibold text-cyan-100">Across devices</legend>
              <p className="text-slate-300">
                Style changes apply immediately in this chat. Save to remember your style and focus
                on your account. Chat history is saved only in this tab.
              </p>
              <label className="flex items-center justify-between gap-2">
                Learning focus
                <select
                  value={draft.focus}
                  className="bg-slate-800 rounded-lg p-2 min-h-10"
                  onChange={(e) => {
                    edit({ ...changes, focus: e.target.value as Preferences["focus"] });
                    notify("");
                  }}
                >
                  {focuses.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="flex gap-2 items-center">
                <input
                  type="checkbox"
                  className="accent-volt size-4"
                  checked={draft.use_results}
                  onChange={(e) => {
                    edit({ ...changes, use_results: e.target.checked });
                    notify("");
                  }}
                />
                Use result summaries in coaching
              </label>
              {saved?.use_results && !draft.use_results && (
                <p>Saving will clear this chat to remove earlier context.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  disabled={profile.isError}
                  onClick={() => persist(draft)}
                >
                  Save preferences
                </button>
                {saved && (
                  <button className="min-h-10 text-rose-200" onClick={() => persist(null)}>
                    Forget preferences &amp; chat
                  </button>
                )}
              </div>
            </fieldset>
            {profile.isError ? (
              <button className="text-amber-200 min-h-10" onClick={() => profile.refetch()}>
                Couldn’t load preferences. Retry
              </button>
            ) : mutation.isError ? (
              <p role="alert">Couldn’t update preferences. Try again.</p>
            ) : (
              <p role="status" className="text-volt">
                {saving ? "Saving…" : notice}
              </p>
            )}
          </details>
          <form
            className="flex items-center rounded-2xl border border-white/15 bg-white/5 p-1.5 focus-within:border-volt"
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim()) void send("chat");
            }}
          >
            <input
              aria-label="Ask Bolt"
              className="min-w-0 flex-1 bg-transparent px-3 outline-none text-base"
              disabled={busy}
              maxLength={400}
              placeholder={answer ? "Ask a follow-up…" : "Ask Bolt anything about this…"}
              value={message}
              onChange={(e) => write(e.target.value)}
            />
            <button
              aria-label="Send message"
              disabled={blocked || !message.trim()}
              className="rounded-xl p-3 bg-volt text-black disabled:opacity-40"
            >
              <ArrowUp size={20} />
            </button>
          </form>
          <p className="text-center text-xs text-slate-400">
            1 credit per new request · Practice is unranked
          </p>
        </footer>
      </SheetContent>
    </Sheet>
  );
}
