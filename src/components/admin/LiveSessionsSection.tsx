import {EventMonitor} from "@/components/live/EventOps";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Hourglass, Radio, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { logActionError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { formatDateTime, formatNumber, minutesSince, plural, timeAgo } from "./format";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Panel,
  Pill,
  RefreshButton,
  Segmented,
  SessionStatusPill,
  StatCard,
  TableSkeleton,
  Toolbar,
  useNow,
} from "./ui";
import type { LiveSession } from "./data-types";

const POLL_MS = 10_000;
/** Matches the System Health "stuck in lobby" threshold. */
const LOBBY_STALE_MINUTES = 15;
/** admin_live_sessions returns at most this many rows. */
const RPC_LIMIT = 50;

type Filter = "all" | "lobby" | "playing";

function isPlaying(status: string) {
  return status === "active" || status === "question_results";
}

export function LiveSessionsSection() {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("playing");
  const now = useNow(5000);

  const load = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc("admin_live_sessions" as never);
    if (rpcError) {
      logActionError(rpcError, "admin_live_sessions");
      setError("Live sessions failed to load. Retrying automatically.");
      return;
    }
    setError(null);
    setSessions((data as unknown as LiveSession[] | null) ?? []);
    setUpdatedAt(Date.now());
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const counts = useMemo(() => {
    const lobby = sessions.filter((s) => s.status === "lobby");
    return {
      all: sessions.length,
      lobby: lobby.length,
      playing: sessions.filter((s) => isPlaying(s.status)).length,
      players: sessions.reduce((a, s) => a + Number(s.participants ?? 0), 0),
      staleLobby: lobby.filter(
        (s) => Number(s.participants) > 0 && minutesSince(s.created_at, now) >= LOBBY_STALE_MINUTES,
      ).length,
    };
  }, [sessions, now]);

  const shown = sessions.filter((s) =>
    filter === "all" ? true : filter === "lobby" ? s.status === "lobby" : isPlaying(s.status),
  );

  return (
    <div className="space-y-6">
      <EventMonitor/>
      <Toolbar>
        <Segmented
          ariaLabel="Filter by status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "lobby", label: "Lobby", count: counts.lobby },
            { value: "playing", label: "In play", count: counts.playing },
          ]}
        />
        <RefreshButton onClick={() => void refresh()} busy={refreshing} updatedAt={updatedAt} />
      </Toolbar>

      {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Open sessions"
          value={formatNumber(counts.all)}
          accent="cyan-jolt"
          icon={Radio}
          loading={loading}
        />
        <StatCard
          label="Players incl. lobbies"
          value={formatNumber(counts.players)}
          hint={counts.all > 0 ? `${(counts.players / counts.all).toFixed(1)} per session` : undefined}
          icon={Users}
          loading={loading}
        />
        <StatCard
          label="In play"
          value={formatNumber(counts.playing)}
          accent="volt"
          loading={loading}
        />
        <StatCard
          label="Waiting in lobby"
          value={formatNumber(counts.lobby)}
          hint={
            counts.staleLobby > 0
              ? `${counts.staleLobby} waiting ${LOBBY_STALE_MINUTES}+ min`
              : undefined
          }
          accent={counts.staleLobby > 0 ? "amber-spark" : "cyan-jolt"}
          icon={Hourglass}
          loading={loading}
        />
      </div>

      <Panel
        eyebrow={`Refreshes every ${POLL_MS / 1000}s`}
        title={
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-2.5" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-volt opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-volt" />
            </span>
            {plural(shown.length, filter === "playing" ? "live game" : "session")}
          </span>
        }
        flush
      >
        {loading ? (
          <TableSkeleton rows={5} />
        ) : shown.length === 0 ? (
          <EmptyState
            message={filter === "playing" ? "No games in progress. Check Lobby for waiting rooms." : "No sessions match this filter"}
            icon={Radio}
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Status</th>
                <th>Code</th>
                <th>Quiz</th>
                <th className="text-right">Players</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const minutes = minutesSince(s.created_at, now);
                const stale =
                  s.status === "lobby" &&
                  Number(s.participants) > 0 &&
                  minutes >= LOBBY_STALE_MINUTES;
                return (
                  <tr key={s.id} className={cn(stale && "bg-amber-spark/5")}>
                    <td>
                      <SessionStatusPill status={s.status} />
                    </td>
                    <td className="text-volt">{s.code}</td>
                    <td className="max-w-[320px] truncate font-sans text-sm text-foreground/85">
                      {s.title}
                    </td>
                    <td className="text-right tabular-nums">{formatNumber(s.participants)}</td>
                    <td
                      className="whitespace-nowrap text-foreground/60"
                      title={formatDateTime(s.created_at)}
                    >
                      {timeAgo(s.created_at, now)}
                      {stale && (
                        <Pill accent="amber-spark" className="ml-2">
                          Waiting {minutes}m
                        </Pill>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
        {sessions.length >= RPC_LIMIT && (
          <p className="border-t border-border px-4 py-2 font-mono text-[10px] uppercase text-foreground/45">
            Showing the {RPC_LIMIT} most recent games
          </p>
        )}
      </Panel>
    </div>
  );
}
