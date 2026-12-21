// Season labels and final placements. Player-facing wording only: no
// "effective status", "competition" or other internal terms.

import { ordinal } from "@/lib/player-stats";

export type LeagueStatus = "draft" | "registration_open" | "active" | "completed";

export const LEAGUE_STATUS_LABEL: Record<LeagueStatus, string> = {
  draft: "Not open yet",
  registration_open: "Registration open",
  active: "Season live",
  completed: "Season over",
};

/** Host-facing names for the stored lifecycle step. */
export const LEAGUE_STAGE_LABEL: Record<LeagueStatus, string> = {
  draft: "Draft",
  registration_open: "Registration open",
  active: "In season",
  completed: "Completed",
};

/** The top three of the official table, in order. */
export function seasonPodium<T extends { standing_position: number }>(rows: readonly T[]): T[] {
  return [...rows]
    .filter((r) => r.standing_position >= 1 && r.standing_position <= 3)
    .sort((a, b) => a.standing_position - b.standing_position)
    .slice(0, 3);
}

/** "Champion", "Finished 2nd", "3rd" or "No games yet". */
export function finalPlacementLabel(
  position: number | null | undefined,
  status: LeagueStatus,
): string {
  if (position == null || position < 1) return "No games yet";
  if (status !== "completed") return ordinal(position);
  return position === 1 ? "Champion" : `Finished ${ordinal(position)}`;
}

/** "Ended 3 Mar", "Ends 3 Mar", or null without a date. Dates are calendar days. */
export function seasonDateLabel(endDate: string | null, status: LeagueStatus): string | null {
  if (!endDate) return null;
  const d = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
  return status === "completed" ? `Ended ${day}` : `Ends ${day}`;
}
