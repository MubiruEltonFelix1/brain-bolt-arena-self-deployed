import { downloadTable } from "@/lib/leagues/export";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { SkeletonList } from "@/components/EmptyState";
import { ConfirmAction } from "@/components/league/confirm-action";
import {
  getLeagueRegistrants,
  setRegistrantStatus,
  type LeagueRegistrant,
} from "@/lib/leagues/api";
import { toastLeagueError } from "@/lib/leagues/errors";
import { logActionError } from "@/lib/errors";

const TAG: Record<LeagueRegistrant["status"], string | null> = {
  active: null,
  withdrawn: "Left",
  removed: "Removed",
};

function joined(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Registered players, with remove and add back. */
export function RegistrantsPanel({
  leagueId,
  reloadKey,
  onChanged,
}: {
  leagueId: string;
  reloadKey: number;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<LeagueRegistrant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getLeagueRegistrants(leagueId)
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((e) => {
        logActionError(e, "load league registrants");
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [leagueId, reloadKey]);

  async function change(r: LeagueRegistrant, status: "active" | "removed") {
    setBusyId(r.profile_id);
    try {
      const next = await setRegistrantStatus(leagueId, r.profile_id, status);
      setRows(
        (prev) =>
          prev?.map((x) => (x.profile_id === r.profile_id ? { ...x, status: next } : x)) ?? prev,
      );
      toast.success(
        status === "removed" ? `${r.display_name} removed` : `${r.display_name} is back in`,
      );
      onChanged();
    } catch (e) {
      toastLeagueError(e, { context: "change registrant status" });
    } finally {
      setBusyId(null);
    }
  }

  const [query, search] = useState("");
  const [status, filter] = useState("all");
  const [limit, show] = useState(25);
  const visible = (rows ?? []).filter(
    (r) =>
      (status === "all" || r.status === status) &&
      r.display_name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const active = rows?.filter((r) => r.status === "active").length ?? 0;

  return (
    <section aria-labelledby="players-heading" className="space-y-3">
      <h2 id="players-heading" className="font-display text-2xl italic uppercase">
        Players <span className="text-foreground/40">· {active} registered</span>
      </h2>
      {failed ? (
        <p className="border border-border bg-card p-5 text-sm text-foreground/60">
          We couldn't load the players. Refresh the page to try again.
        </p>
      ) : rows === null ? (
        <SkeletonList rows={2} height="h-14" />
      ) : rows.length === 0 ? (
        <div className="border-2 border-dashed border-border p-8 text-center text-sm text-foreground/50">
          No one has registered yet. Share the league code to get players in.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              placeholder="Find a player"
              aria-label="Find a player"
              className="min-w-0 w-full sm:w-auto flex-auto min-h-11 px-3 rounded-xl bg-card border border-border"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                show(25);
              }}
            />
            <select
              aria-label="Registration status"
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                show(25);
              }}
              className="bg-card rounded-xl border border-border min-h-11 px-3"
            >
              <option value="all">All players</option>
              <option value="active">Active</option>
              <option value="withdrawn">Left</option>
              <option value="removed">Removed</option>
            </select>
            <button
              disabled={!visible.length}
              className="min-h-11 text-volt font-bold px-2 disabled:opacity-40"
              onClick={() =>
                downloadTable("players", [
                  ["Player", "Status", "Joined", "Games"],
                  ...visible.map((r) => [
                    r.display_name,
                    r.status,
                    r.registered_at,
                    r.games_played,
                  ]),
                ])
              }
            >
              Export CSV
            </button>
          </div>
          <p role="status" className="text-sm text-white/65">
            {visible.length
              ? "Showing " + Math.min(limit, visible.length) + " of " + visible.length
              : "No matching players"}
          </p>
          <ul className="bg-card border border-border divide-y divide-border">
            {visible.slice(0, limit).map((r) => {
              const tag = TAG[r.status];
              return (
                <li key={r.profile_id} className="flex items-center gap-3 px-4 py-3">
                  <PlayerAvatar
                    avatarId={r.avatar_id}
                    seed={r.profile_id}
                    size={32}
                    className={r.status === "active" ? "" : "opacity-50"}
                  />
                  <div
                    className={`min-w-0 flex-1 ${r.status === "active" ? "" : "text-foreground/60"}`}
                  >
                    <p className="flex items-center gap-2">
                      <span className="font-bold truncate">{r.display_name}</span>
                      {tag && (
                        <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-border text-foreground/60">
                          {tag}
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[10px] uppercase text-foreground/50">
                      Joined {joined(r.registered_at)} · {r.games_played} game
                      {r.games_played === 1 ? "" : "s"}
                    </p>
                  </div>
                  {r.status === "removed" ? (
                    <button
                      type="button"
                      disabled={busyId === r.profile_id}
                      onClick={() => void change(r, "active")}
                      className="min-h-11 border border-border px-3 font-mono text-[11px] uppercase hover:border-volt hover:text-volt disabled:opacity-50"
                    >
                      Add back
                    </button>
                  ) : (
                    <ConfirmAction
                      title={`Remove ${r.display_name}?`}
                      body="Their points leave the official table and they can't register again unless you add them back."
                      confirmLabel="Remove"
                      danger
                      disabled={busyId === r.profile_id}
                      onConfirm={() => void change(r, "removed")}
                      className="min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/50 hover:text-pink-shock disabled:opacity-50"
                    >
                      Remove
                    </ConfirmAction>
                  )}
                </li>
              );
            })}
          </ul>
          {limit < visible.length && (
            <button className="text-volt min-h-11" onClick={() => show(limit + 25)}>
              Show more players
            </button>
          )}
        </>
      )}
    </section>
  );
}
