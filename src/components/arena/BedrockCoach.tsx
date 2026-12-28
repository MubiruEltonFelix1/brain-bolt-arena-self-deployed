import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { balance, credits, idle, styles, readMemory, type Memory } from "@/lib/ai/bolt-memory";
import { getCoachUsage, askCompanion } from "@/lib/api/companion.functions";
import type { CoachInput, CoachReply } from "@/lib/ai/companion";
import { useAuthUser } from "@/hooks/use-auth-user";
import type { Card } from "@/lib/bolt-coach";

const errors = {
  configuration:
    "Bolt’s AI model is unavailable. The site administrator needs to check Bedrock access.",
  limit: "Bolt is cooling down. Check the timer before asking again.",
  paused: "AI coaching is paused. You can still use the practice tools.",
  invalid: "Bolt couldn’t format this answer. Please try again.",
  unavailable: "Bolt couldn’t reach the AI service. Please try again later.",
};
const button =
  "rounded-xl min-h-11 px-3 font-semibold bg-cyan-200/10 text-cyan-100 hover:bg-cyan-200/20 disabled:opacity-50";
type Props = { card?: Card; topic: string; summary?: string };
export function BedrockCoach(props: Props) {
  const { user } = useAuthUser();
  if (!user || user.is_anonymous)
    return (
      <p className="text-sm text-white/70">Sign in for AI coaching and personalised practice.</p>
    );
  return <Conversation key={user.id} owner={user.id} {...props} />;
}

function Conversation({ owner, card, topic, summary }: Props & { owner: string }) {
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
  function save(m: Memory) {
    remember(m);
    try {
      if (m.time) sessionStorage.setItem(storage, JSON.stringify(m));
      else sessionStorage.removeItem(storage);
    } catch {
      /* keep in React state */
    }
  }
  const usageKey = ["bolt-wallet", owner];
  const usage = useQuery({
    queryKey: usageKey,
    queryFn: () => getCoachUsage(),
    staleTime: 5000,
    retry: 1,
  });
  const wallet = balance(usage.data ?? [], now);
  const blocked = busy || wallet.wait > 0;
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  function clear() {
    save(readMemory(null, 0));
    setAnswer(undefined);
    setLast("");
    write("");
    setError("");
    choose(undefined);
    client.removeQueries({ queryKey: ["bolt-coach", owner] });
  }
  useEffect(() => {
    if (memory.time && now - memory.time >= idle && !busy) clear();
  }, [now, memory.time, busy]);
  const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  async function send(mode: CoachInput["mode"]) {
    if (lock.current || blocked) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const input: CoachInput = {
      mode,
      topic: topic.trim().slice(0, 400),
      key: card?.answer.trim().slice(0, 500),
      summary: summary?.slice(0, 500),
    };
    const context = Date.now() - memory.time < idle ? memory : readMemory(null, 0);
    input.style = context.style;
    if (mode === "chat") input.message = message.trim();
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
        time: Date.now(),
        turns: [...context.turns, { player: player.slice(0, 400), bolt: bolt.slice(0, 900) }].slice(
          -4,
        ),
      });
      setAnswer(response);
      choose(undefined);
      setLast(input.message ?? "");
      if (mode === "chat") write("");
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
  return (
    <div className="mt-4 pt-3 border-t border-white/15 text-sm text-left space-y-3 break-words">
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs mb-2">
        <strong className="text-volt">
          {usage.data ? wallet.left + "/" + credits + " Bolt credits" : "Bolt credits"}
        </strong>
        <span className="tabular-nums">
          {wallet.wait
            ? "Ready in " + clock(wallet.wait)
            : wallet.refill
              ? "Next credit in " + clock(Math.ceil((wallet.refill - now) / 1000))
              : "1 per request · 12 per hour"}
        </span>
      </div>
      {!card && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Coaching style">
            {styles.map((style) => (
              <button
                key={style}
                disabled={busy}
                aria-pressed={memory.style === style}
                className="rounded-full min-h-10 px-3 text-xs bg-white/5 aria-pressed:bg-volt aria-pressed:text-black font-bold"
                onClick={() => save({ ...memory, style, time: Date.now() })}
              >
                {style}
              </button>
            ))}
          </div>
          <div className="flex gap-2 justify-between items-start text-xs text-white/75">
            <details className="min-w-0">
              <summary className="cursor-pointer py-2">
                Memory · {memory.turns.length}/4 exchanges · expires after 15 min idle
              </summary>
              <p>Only in this tab. Your style applies to the next reply.</p>
              {memory.turns.map((t, i) => (
                <div key={i} className="mt-2 rounded-xl bg-black/30 p-3">
                  <strong>{t.player}</strong>
                  <p>{t.bolt}</p>
                </div>
              ))}
            </details>
            <button className="shrink-0 text-cyan-200 py-2" disabled={busy} onClick={clear}>
              Clear memory
            </button>
          </div>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className={button}
          disabled={blocked}
          onClick={() => send(card ? "explain" : "plan")}
        >
          {card ? "Ask Bolt to explain" : "Get my study plan"}
        </button>
        {!card && (
          <button disabled={blocked} className={button} onClick={() => send("practice")}>
            Practice with AI
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
      {busy && <p role="status">Bolt is thinking…</p>}
      {answer && (
        <div aria-live="polite" className="rounded-xl p-4 space-y-3 bg-black/25">
          {last && <p className="text-white/70">{last}</p>}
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
                    " block w-full text-left " +
                    (choice !== undefined && i === answer.correct ? "ring-2 ring-volt" : "")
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
                              (i === answer.correct ? "Solved practice. " : "Missed practice. ") +
                              t.player.slice(0, 365),
                          }
                        : t,
                    );
                    save({ ...memory, turns, time: Date.now() });
                  }}
                >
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
      )}
      {!card && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (message.trim()) void send("chat");
          }}
        >
          <input
            aria-label="Ask Bolt"
            className="min-w-0 flex-1 rounded-xl bg-black/30 px-3"
            disabled={busy}
            maxLength={400}
            placeholder="Ask Bolt a study question…"
            value={message}
            onChange={(e) => write(e.target.value)}
          />
          <button className={button} disabled={blocked || !message.trim()}>
            Ask
          </button>
        </form>
      )}
      <p className="text-xs text-white/65">
        Amazon Bedrock · AI can make mistakes.{" "}
        {card
          ? "Sends the question and quiz key on request."
          : "Uses the suggested topic, your study summary and messages on request. Avoid personal details."}
      </p>
    </div>
  );
}
