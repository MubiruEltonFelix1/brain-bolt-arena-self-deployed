import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { askCompanion } from "@/lib/api/companion.functions";
import type { CoachInput, CoachReply } from "@/lib/ai/companion";
import { useAuthUser } from "@/hooks/use-auth-user";
import type { Card } from "@/lib/bolt-coach";

const errors = {
  configuration:
    "Bolt’s AI model is unavailable. The site administrator needs to check Bedrock access.",
  limit: "You’ve reached 12 Bolt requests in the last hour. Try again later.",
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
  async function send(mode: CoachInput["mode"]) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const input: CoachInput = {
      mode,
      topic: topic.trim().slice(0, 400),
      key: card?.answer.trim().slice(0, 500),
      summary: summary?.slice(0, 500),
    };
    if (mode === "chat") {
      input.message = message.trim();
      if (answer)
        input.previous = (
          last +
          " " +
          ("reply" in answer ? answer.reply : answer.question + " " + answer.explanation)
        ).slice(0, 900);
    }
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
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 pt-3 border-t border-white/15 text-sm text-left space-y-3 break-words">
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={busy} onClick={() => send(card ? "explain" : "plan")}>
          {card ? "Ask Bolt to explain" : "Get my study plan"}
        </button>
        {!card && (
          <button disabled={busy} className={button} onClick={() => send("practice")}>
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
                  onClick={() => choose(i)}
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
          <button className={button} disabled={busy || !message.trim()}>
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
