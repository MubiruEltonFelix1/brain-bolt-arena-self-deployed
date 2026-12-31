import { useEffect, useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../ui/dialog";
import { csvCell } from "../hosting/model";
import { supabase } from "@/integrations/supabase/client";
import { runtimeHealth } from "@/lib/runtime-health";
import { getAnswerKind } from "@/lib/question-registry";

export const operations = supabase.rpc.bind(supabase) as unknown as <T = unknown>(
  name: "event_control" | "event_deck" | "event_pulse" | "event_monitor",
  args: Record<string, unknown>,
) => Promise<{ data: T | null; error: { message: string } | null }>;
export async function roster(id: string) {
  const page = (start: number) =>
    supabase
      .from("participants")
      .select("id,nickname,score,streak,confidence_streak,team_id,avatar_id,joined_at", {
        count: start === 0 ? "exact" : undefined,
      })
      .eq("session_id", id)
      .order("joined_at")
      .order("id")
      .range(start, start + 499);
  const first = await page(0);
  if (!first.data) return null;
  const rows = first.data;
  while (rows.length < (first.count ?? 0)) {
    const next = await page(rows.length);
    if (!next.data) return null;
    if (!next.data.length) break;
    rows.push(...next.data);
  }
  return rows.sort((a, b) => b.score - a.score);
}

type Room = {
  id: string;
  code: string;
  status: string;
  paused_at?: string | null;
  current_question_index: number;
  current_question_revealed: boolean;
  current_question_started_at: string | null;
  question_order?: string[] | null;
  recovery_version?: number;
  round_reset?: number;
};
type Delta = [string, number, number, number, boolean, boolean];
export function useBatch(room: Room | null) {
  const latest = useRef(room);
  latest.current = room;
  return (msg: { [key: string]: unknown }) => {
    const s = latest.current,
      p = msg.payload as { q: string; version: number; rows: Delta[] } | undefined;
    if (
      !p ||
      !s ||
      s.recovery_version !== p.version ||
      s.question_order?.[s.current_question_index] !== p.q ||
      !Array.isArray(p.rows) ||
      p.rows.some((r) => !Array.isArray(r) || typeof r[0] !== "string")
    )
      return;
    const map = new Map(p.rows.map((r) => [r[0], r]));
    const update = <T extends { id: string }>(seat: T) => {
      const r = map.get(seat.id);
      return r ? { ...seat, score: r[1], streak: r[2], confidence_streak: r[3] } : seat;
    };
    return { update, q: p.q, answered: p.rows.filter((r) => r[4]) };
  };
}

export function usePulse(
  id: string,
  enabled: boolean,
  paired: boolean,
  large: boolean,
  connected: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    let stop = false,
      timer: number,
      ms: number | null = null;
    async function beat() {
      const t = performance.now();
      try {
        const result = await operations("event_pulse", {
          room_id: id,
          remote_connected: paired,
          large_room: large && connected,
          display_connected: connected,
          api_ms: ms,
          issues: Object.values(runtimeHealth()).reduce((a, b) => a + b, 0),
        });
        ms = result.error ? null : Math.round(performance.now() - t);
      } catch {
        ms = null;
      }
      if (!stop)
        timer = window.setTimeout(beat, ms === null ? 15000 : large && connected ? 1000 : 12000);
    }
    void beat();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [enabled, id, paired, large, connected]);
}
const actions = {
  freeze: "Pause the question clock and block new submissions.",
  resume: "Resume the paused question clock.",
  recover: "Request a fresh session snapshot on connected screens. Scores stay unchanged.",
  reopen:
    "Start the timer again for unanswered players. Players have already seen the answer. Existing submissions stand.",
  restart:
    "Delete this round’s answers and restore starting scores and streaks. Everyone plays this question again.",
  void: "Remove this round’s answers and points, restore streaks and skip the question.",
  recalculate:
    "Rebuild scores from the start of this round and recorded points. This does not regrade responses.",
  transfer:
    "Give this independent game and its report to another eligible host. You lose control immediately. They can resume from Host history.",
  export: "Download the current standings with player names, scores, streaks and team IDs.",
};
type Action = keyof typeof actions;
export function EventActions({ room, onDone }: { room: Room; onDone: () => void }) {
  const [open, show] = useState(false),
    [action, choose] = useState<Action | null>(null),
    [recipient, set] = useState(""),
    [busy, wait] = useState(false);
  useEffect(
    () => choose(null),
    [
      room.current_question_index,
      room.recovery_version,
      room.current_question_started_at,
      room.current_question_revealed,
    ],
  );
  const list: Action[] = ["recover", "export", "transfer"];
  if (room.status === "active") {
    if (room.current_question_revealed) list.unshift("reopen", "recalculate");
    else list.unshift(room.paused_at ? "resume" : "freeze");
    list.push("restart", "void");
  }
  async function apply(op: Action) {
    wait(true);
    try {
      const { data, error } = await operations<string[][]>("event_control", {
        room_id: room.id,
        idx: room.current_question_index,
        revision: room.recovery_version,
        started: room.current_question_started_at,
        op,
        recipient: recipient.trim() || null,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      if (op === "export" && data) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(
            [
              ["Player,Score,Streak,Team", ...data.map((row) => row.map(csvCell).join(","))].join(
                "\r\n",
              ),
            ],
            { type: "text/csv" },
          ),
        );
        a.download = "standings-" + room.code + ".csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      } else if (op === "transfer") {
        window.location.replace("/hosting");
      } else onDone();
      show(false);
      choose(null);
      toast.success("Done · " + op);
    } catch {
      toast.error("Check your connection and refresh before retrying.");
    } finally {
      wait(false);
    }
  }
  if (room.recovery_version == null) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!busy) {
          show(o);
          choose(null);
          set("");
        }
      }}
    >
      <DialogTrigger asChild>
        <button title="Recovery and results" aria-label="Recovery and results" className="p-2">
          <LifeBuoy size={20} />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-auto" onKeyDown={(e) => e.stopPropagation()}>
        <DialogTitle>Game recovery · {room.code}</DialogTitle>
        {action ? (
          <>
            <p>{actions[action]}</p>
            {action === "transfer" && (
              <input
                className="border rounded p-3 bg-background"
                placeholder="New host username"
                aria-label="New host username"
                value={recipient}
                onChange={(e) => set(e.target.value)}
              />
            )}
            <button
              className="bg-primary text-primary-foreground font-bold p-3 rounded"
              disabled={busy || (action === "transfer" && !recipient.trim())}
              onClick={() => apply(action)}
            >
              Confirm {action}
            </button>
            <button disabled={busy} onClick={() => choose(null)}>
              Back
            </button>
          </>
        ) : (
          list.map((op) => (
            <button key={op} className="text-left border-b py-2" onClick={() => choose(op)}>
              <strong className="capitalize">{op}</strong>
              <span className="block text-sm text-muted-foreground">{actions[op]}</span>
            </button>
          ))
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Readiness({ id, art }: { id: string; art: string }) {
  const [result, set] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [size, expect] = useState(30);
  async function check() {
    wait(true);
    set([]);
    const ch = supabase.channel("preflight:" + crypto.randomUUID());
    try {
      const live = new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), 7000);
        ch.subscribe((status) => {
          clearTimeout(timer);
          resolve(status === "SUBSCRIBED");
        });
      });
      const t = performance.now();
      const { data, error } = await supabase
        .from("questions")
        .select(
          "id,text,question_type,options,correct_index,image_url,audio_url,correct_number,correct_lat,correct_lng,accepted_answers",
        )
        .eq("quiz_id", id)
        .eq("is_playable", true)
        .abortSignal(AbortSignal.timeout(8000));
      const ms = Math.round(performance.now() - t);
      const rows = data ?? [];
      const invalid = rows.filter((q) => {
        const kind = getAnswerKind(q.question_type);
        const n = Array.isArray(q.options) ? q.options.length : 0;
        return (
          !q.text?.trim() ||
          (kind === "number" && q.correct_number == null) ||
          (kind === "geo" && (q.correct_lat == null || q.correct_lng == null)) ||
          (q.question_type === "audio" && !q.audio_url) ||
          (["image_mcq", "image_reveal"].includes(q.question_type) && !q.image_url) ||
          (q.question_type === "type" &&
            (!Array.isArray(q.accepted_answers) || !q.accepted_answers.length)) ||
          (kind === "order" && n < 2) ||
          (kind === "choice" && (n < 2 || q.correct_index < 0 || q.correct_index >= n))
        );
      });
      const media = new Set(
        [art, ...rows.flatMap((q) => [q.image_url, q.audio_url])].filter((u): u is string => !!u),
      );
      const urls = Array.from(media);
      let failed = 0;
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (urls.length) {
            try {
              const r = await fetch(urls.pop()!, {
                method: "HEAD",
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) failed++;
            } catch {
              failed++;
            }
          }
        }),
      );
      set([
        navigator.onLine ? "Network online" : "Network offline",
        error ? "Database unavailable" : "Database · " + ms + " ms",
        (await live) ? "Realtime connected" : "Realtime unavailable",
        !rows.length
          ? "No playable questions confirmed"
          : invalid.length
            ? invalid.length + " questions need review"
            : rows.length + " questions checked",
        failed
          ? failed + " media links unverified · preview before hosting"
          : media.size + " media links checked",
      ]);
    } catch {
      set(["Check failed. Verify your connection and retry."]);
    } finally {
      void supabase.removeChannel(ch);
      wait(false);
    }
  }
  return (
    <details className="rounded-xl border p-4 text-sm space-y-3">
      <summary className="cursor-pointer font-bold">Check game readiness</summary>
      <label>
        Expected players{" "}
        <input
          className="bg-background border rounded p-1 w-20"
          type="number"
          min="1"
          value={size}
          onChange={(e) => expect(Number(e.target.value))}
        />
      </label>
      <p>
        {size >= 100 ? "Large-room mode starts at 100 seats. " : ""}Capacity unverified. Pair an
        optional remote in the lobby.
      </p>
      <button type="button" className="underline font-bold" disabled={busy} onClick={check}>
        {busy ? "Checking…" : "Run checks"}
      </button>
      {result.map((r) => (
        <p key={r}>{r}</p>
      ))}
    </details>
  );
}

type Health = {
  rooms: {
    code: string;
    status: string;
    seats: number;
    seen: string;
    ms: number | null;
    large: boolean;
    issues: number;
    connected: boolean;
    remote: boolean;
    paused: boolean;
  }[];
  events: { code: string; at: string; action: string; affected: number }[];
};
export function EventMonitor() {
  const { data, error } = useQuery({
    queryKey: ["event-monitor"],
    queryFn: async () => {
      const r = await operations<Health>("event_monitor", {});
      if (r.error) throw Error(r.error.message);
      return r.data;
    },
    refetchInterval: 10000,
    retry: false,
  });
  const rooms = data?.rooms.filter((r) => Date.now() - Date.parse(r.seen) <= 45000) ?? [];
  const times = rooms.flatMap((r) => (r.ms == null ? [] : [r.ms])).sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  return (
    <details className="border rounded-xl p-4 text-sm space-y-2">
      <summary className="cursor-pointer font-bold">
        Display health ·{" "}
        {error ? "Unavailable" : data ? data.rooms.length + " recent rooms" : "Checking…"}
      </summary>
      <p>
        Last hour · registered seats, display round trip and browser issues since page load. A stale
        display may be offline.
      </p>
      {data && !error && (
        <p>
          {rooms.length} recent displays · {rooms.reduce((n, r) => n + r.seats, 0)} seats ·{" "}
          {rooms.filter((r) => r.remote).length} remotes{" "}
          {p95 != null && " · p95 across displays " + p95 + " ms"}
        </p>
      )}
      {data?.rooms.map((r) => (
        <p key={r.code}>
          {r.code} · {r.paused ? "Paused" : r.status} · {r.seats} seats ·{" "}
          {Date.now() - Date.parse(r.seen) > 45000 ? "Stale" : "Recent"} ·{" "}
          {r.ms == null ? "Measuring" : r.ms + " ms"} · {r.issues} issues{" "}
          {r.large ? "· Batched" : ""}{" "}
          {!r.connected ? "· Reconnecting" : r.remote ? "· Remote paired" : ""}
        </p>
      ))}
      <strong>Recent host actions</strong>
      {data?.events.map((a, i) => (
        <p key={i}>
          {new Date(a.at).toLocaleString()} · {a.code} · {a.action} · {a.affected} rows
        </p>
      ))}
    </details>
  );
}
