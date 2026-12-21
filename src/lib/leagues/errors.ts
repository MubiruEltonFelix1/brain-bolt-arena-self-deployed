// Plain-language copy for the stable `league.<reason>` errors raised by the
// league RPCs. Anything else falls through to the shared classifier, which
// already handles network, permission and host-access failures.

import { toast } from "sonner";
import { logActionError, toastError } from "@/lib/errors";

const COPY: Record<string, string> = {
  "league.sign_in_required": "Sign in to continue.",
  "league.not_found": "We couldn't find that league.",
  "league.profile_missing": "Open your profile once to finish setting it up, then try again.",
  "league.removed": "The host removed you from this league. Ask them to add you back.",
  "league.registration_closed": "This league isn't taking new players right now.",
  "league.code_required": "This league is private. Enter its league code to join.",
  "league.code_invalid": "That league code doesn't match. Check it with your host.",
  "league.season_ended": "The season is over, so the standings are final.",
  "league.not_owner": "Only the league host can do that.",
  "league.invalid_status": "That change isn't allowed.",
  "league.registrant_not_found": "That player isn't registered in this league.",
  "league.code_unavailable": "We couldn't make a new code just now. Try again.",
  "league.not_active": "Start the season before you run a matchday.",
  "league.quiz_invalid": "Pick one of your quizzes for this matchday.",
  "league.game_mode_invalid": "Pick a game mode for this matchday.",
  "league.matchday_started": "This matchday has already started, so it can't be cancelled.",
  "league.matchday_unavailable": "We couldn't open the lobby. Try again.",
};

function messageOf(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    const m = (error as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  return "";
}

/** Friendly copy for a known league failure, or null. */
export function leagueErrorMessage(error: unknown): string | null {
  const message = messageOf(error);
  const key = message.match(/league\.[a-z_]+/)?.[0];
  if (key && COPY[key]) return COPY[key];
  // Raised by the shared lobby preparer when a quiz has nothing to play.
  if (/no playable questions/i.test(message)) {
    return "That quiz has no playable questions yet. Add some, then start the matchday.";
  }
  return null;
}

/** One toast per failed league action, with the technical error logged. */
export function toastLeagueError(
  error: unknown,
  options: { context: string; retry?: () => void; onHostAccess?: () => void },
): void {
  const friendly = leagueErrorMessage(error);
  if (friendly) {
    logActionError(error, options.context);
    toast.error(friendly);
    return;
  }
  toastError(error, options);
}
