import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Flame, MessageCircle, Copy, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { ArenaListItem } from "@/lib/arena";
import { cover } from "@/lib/arena-discovery";
import { dailyPlan, dayNumber, guestHistory, resultMessage, type Finish } from "@/lib/daily";
import { toast } from "sonner";

async function history(owner?: string) {
  if (!owner) return guestHistory();
  const runs: Finish[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await supabase
      .from("competition_results")
      .select("quiz_id,completed_at,final_score")
      .eq("profile_id", owner)
      .is("session_id", null)
      .order("completed_at", { ascending: false })
      .order("id")
      .range(offset, offset + size - 1);
    if (error) throw error;
    for (const row of data)
      if (row.quiz_id && row.completed_at)
        runs.push({
          id: row.quiz_id,
          score: row.final_score,
          day: dayNumber(Date.parse(row.completed_at)),
        });
    if (data.length < size) return runs;
  }
}

export function ResultLinks({
  id,
  title,
  score,
  streak,
}: {
  id: string;
  title: string;
  score: number;
  streak?: number;
}) {
  const { text, whatsapp } = resultMessage(
    typeof window === "undefined" ? "" : window.location.origin,
    id,
    title,
    score,
    streak,
  );
  return (
    <div className="flex gap-2 text-sm font-bold">
      <a
        className="inline-flex items-center justify-center gap-2 flex-1 rounded-xl bg-emerald-400/15 text-emerald-300 min-h-11 px-2"
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle size={18} />
        WhatsApp
      </a>
      <button
        className="flex items-center gap-2 rounded-xl border border-white/20 px-3 min-h-11"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            toast.success("Result copied");
          } catch {
            toast.error("Clipboard unavailable. Try sharing instead.");
          }
        }}
      >
        <Copy size={16} /> Copy
      </button>
    </div>
  );
}

function Goal({ value, target, label }: { value: number; target: number; label: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-sm mb-2">
        <span>{label}</span>
        <strong className="text-cyan-200">
          {value >= target ? <Check aria-label="Complete" size={18} /> : value + " / " + target}
        </strong>
      </div>
      <progress
        className="w-full h-2 block accent-cyan-300"
        max={target}
        value={Math.min(value, target)}
        aria-label={label}
      />
    </div>
  );
}

export function DailyBolt({ items, owner }: { items: ArenaListItem[]; owner?: string }) {
  const client = useQueryClient();
  const [day, setDay] = useState(() => dayNumber());
  useEffect(() => {
    const sync = () => setDay(dayNumber());
    const timer = setInterval(sync, 15000);
    window.addEventListener("focus", sync);
    const refreshGuest = () => {
      if (!owner) void client.invalidateQueries({ queryKey: ["arena", "daily", "guest"] });
    };
    window.addEventListener("storage", refreshGuest);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", refreshGuest);
    };
  }, [client, owner]);
  const progress = useQuery({
    queryKey: ["arena", "daily", owner ?? "guest", day],
    queryFn: () => history(owner),
    refetchOnMount: "always",
    enabled: items.length > 0 && typeof window !== "undefined",
    retry: 1,
  });
  const plan = dailyPlan(items, progress.data ?? [], day);
  const { bolt, best, streak } = plan;
  if (!bolt) return null;
  return (
    <section
      aria-label="Daily Bolt"
      className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4"
    >
      <div className="relative isolate overflow-hidden rounded-3xl bg-[#09172c] p-5 sm:p-7 flex flex-col items-start justify-center gap-3">
        <img
          alt=""
          src={cover(bolt.id, bolt.title, bolt.arena_category ?? "")}
          className="absolute inset-0 size-full object-cover -z-20"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#020b1c] via-[#020b1c]/85 to-[#020b1c]/40" />
        <h2 className="flex gap-2 items-center tracking-widest uppercase font-bold text-volt">
          <Zap fill="currentColor" size={18} /> Daily Bolt
        </h2>
        <h3 className="font-display uppercase italic text-3xl sm:text-4xl max-w-md break-words">
          {bolt.title}
        </h3>
        <p className="text-sm">
          {bolt.question_count} questions ·{" "}
          {best == null
            ? "New quiz at 00:00 UTC"
            : "Completed · Best today " + best.toLocaleString() + " pts"}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/arena/$quizId"
            params={{ quizId: bolt.id }}
            className="inline-flex items-center text-black rounded-xl bg-volt px-5 min-h-11 font-bold"
          >
            {best == null ? "Play today’s Bolt" : "Play again"}
          </Link>
          {best != null && (
            <ResultLinks id={bolt.id} title={bolt.title} score={best} streak={streak} />
          )}
        </div>
      </div>
      <div className="rounded-3xl border border-white/10 bg-card p-5 space-y-4">
        {progress.isError ? (
          <button onClick={() => void progress.refetch()} className="text-volt">
            Progress unavailable. Retry
          </button>
        ) : !progress.data ? (
          <p role="status">Loading challenges…</p>
        ) : (
          <>
            <div className="flex flex-wrap justify-between gap-2 items-center">
              <h3 className="text-lg font-bold">Your challenges</h3>
              <span className="inline-flex items-center gap-1 font-bold text-amber-spark">
                <Flame size={18} />
                {streak}-day streak
              </span>
            </div>
            <Goal label="Today · Finish the Daily Bolt" target={1} value={Number(best != null)} />
            {items.length > 1 && (
              <Goal label="Today · Play two different quizzes" target={2} value={plan.daily} />
            )}
            <Goal
              label="This week · Play different quizzes"
              target={Math.min(5, items.length)}
              value={plan.weekly}
            />
            <Goal label="This week · Play on three days" target={3} value={plan.activeDays} />
            <p className="text-xs text-foreground/70">
              {plan.playedToday
                ? "Streak secured today."
                : "Finish any Arena quiz today to keep your streak."}{" "}
              Weeks start Monday UTC.{!owner && " Guest progress stays in this browser."}
            </p>
          </>
        )}
      </div>
      {plan.picks.length > 0 && (
        <div className="min-w-0 lg:col-span-2">
          <h3 className="font-bold mb-3">
            For you{" "}
            <span className="text-sm font-normal text-foreground/65">
              · Based on your recent topics
            </span>
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {plan.picks.map((q) => (
              <Link
                key={q.id}
                to="/arena/$quizId"
                params={{ quizId: q.id }}
                className="flex items-center gap-3 bg-card rounded-xl min-w-56 flex-1 p-2 hover:text-volt"
              >
                <img
                  alt=""
                  className="size-14 rounded-lg object-cover"
                  src={cover(q.id, q.title, q.arena_category ?? "")}
                />
                <span className="text-sm font-bold line-clamp-2">{q.title}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
