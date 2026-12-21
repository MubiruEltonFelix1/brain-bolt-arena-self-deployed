// What the join and lobby screens tell a player about a league game.
//
// Joining is never blocked: guests can always play. The prompt only explains
// whether this game will count for them and the one thing to do if not.

import type { RegistrationStatus } from "@/lib/leagues/registration";

export type JoinPromptContext = {
  visibility: "public" | "private";
  viewer_registration_status: RegistrationStatus | null;
  registration_open: boolean;
};

export type JoinPromptInput = {
  signedIn: boolean;
  /**
   * The player's seat in this game: not joined yet, joined as a guest (no
   * account on the seat), or joined with their account.
   */
  seat: "none" | "guest" | "linked";
};

export type JoinPrompt =
  /** Not a league game. */
  | "none"
  /** Registered and signed in: this game counts. */
  | "counts"
  /** Signed in, public league, not registered yet. */
  | "register"
  /** Signed in, private league, not registered: needs the league code. */
  | "enter-code"
  /** Guest who has not joined yet: sign in first so the result is saved. */
  | "sign-in-first"
  /** Joined as a guest: save the result after the game to count it. */
  | "save-after-game"
  /** Not registered and the league is not taking players. */
  | "closed"
  /** The host removed this player from the league. */
  | "removed";

export function leagueJoinPrompt(
  ctx: JoinPromptContext | null,
  input: JoinPromptInput,
): JoinPrompt {
  if (!ctx) return "none";
  const status = input.signedIn ? ctx.viewer_registration_status : null;

  if (input.seat === "guest") {
    if (status === "removed") return "removed";
    return ctx.registration_open || status === "active" ? "save-after-game" : "closed";
  }
  if (!input.signedIn) return ctx.registration_open ? "sign-in-first" : "closed";
  if (status === "removed") return "removed";
  if (status === "active") return "counts";
  if (!ctx.registration_open) return "closed";
  if (ctx.visibility === "private") return "enter-code";
  return "register";
}

/** One short line for each prompt. Null when nothing should be shown. */
export function joinPromptCopy(prompt: JoinPrompt): string | null {
  switch (prompt) {
    case "none":
      return null;
    case "counts":
      return "You're registered, so this game counts toward your league points.";
    case "register":
      return "Register to earn league points from this game.";
    case "enter-code":
      return "Ask your host for the league code to earn points from this game.";
    case "sign-in-first":
      return "Sign in before you join so this game counts for you. You can also play as a guest.";
    case "save-after-game":
      return "You're playing as a guest. Save your result after the game, then register, to count it.";
    case "closed":
      return "This league isn't taking new players, so this game won't count for you.";
    case "removed":
      return "You were removed from this league, so this game won't count for you.";
  }
}
