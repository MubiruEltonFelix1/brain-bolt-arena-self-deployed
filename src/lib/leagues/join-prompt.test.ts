import { describe, expect, test } from "bun:test";
import {
  joinPromptCopy,
  leagueJoinPrompt,
  type JoinPrompt,
  type JoinPromptContext,
} from "@/lib/leagues/join-prompt";

const open: JoinPromptContext = {
  visibility: "public",
  viewer_registration_status: null,
  registration_open: true,
};

describe("leagueJoinPrompt", () => {
  test("ordinary games show nothing", () => {
    expect(leagueJoinPrompt(null, { signedIn: true, seat: "none" })).toBe("none");
  });

  test("registered players are told the game counts", () => {
    const ctx = { ...open, viewer_registration_status: "active" as const };
    expect(leagueJoinPrompt(ctx, { signedIn: true, seat: "none" })).toBe("counts");
    expect(leagueJoinPrompt(ctx, { signedIn: true, seat: "linked" })).toBe("counts");
  });

  test("signed-in players of a public league are offered registration", () => {
    expect(leagueJoinPrompt(open, { signedIn: true, seat: "none" })).toBe("register");
    expect(
      leagueJoinPrompt(
        { ...open, viewer_registration_status: "withdrawn" },
        { signedIn: true, seat: "linked" },
      ),
    ).toBe("register");
  });

  test("private leagues point at the league code", () => {
    expect(
      leagueJoinPrompt({ ...open, visibility: "private" }, { signedIn: true, seat: "none" }),
    ).toBe("enter-code");
  });

  test("guests are asked to sign in before joining, and to save after joining", () => {
    expect(leagueJoinPrompt(open, { signedIn: false, seat: "none" })).toBe("sign-in-first");
    expect(leagueJoinPrompt(open, { signedIn: false, seat: "guest" })).toBe("save-after-game");
  });

  test("a guest seat stays a guest seat even if the player signs in later", () => {
    const ctx = { ...open, viewer_registration_status: "active" as const };
    expect(leagueJoinPrompt(ctx, { signedIn: true, seat: "guest" })).toBe("save-after-game");
  });

  test("closed seasons and removed players get no call to action", () => {
    const closed = { ...open, registration_open: false };
    expect(leagueJoinPrompt(closed, { signedIn: true, seat: "none" })).toBe("closed");
    expect(leagueJoinPrompt(closed, { signedIn: false, seat: "none" })).toBe("closed");
    expect(
      leagueJoinPrompt(
        { ...open, viewer_registration_status: "removed" },
        { signedIn: true, seat: "none" },
      ),
    ).toBe("removed");
  });

  test("a registration status is ignored for signed-out viewers", () => {
    const ctx = { ...open, viewer_registration_status: "active" as const };
    expect(leagueJoinPrompt(ctx, { signedIn: false, seat: "none" })).toBe("sign-in-first");
  });
});

describe("joinPromptCopy", () => {
  const ALL: JoinPrompt[] = [
    "none",
    "counts",
    "register",
    "enter-code",
    "sign-in-first",
    "save-after-game",
    "closed",
    "removed",
  ];

  test("every prompt except none has one plain line", () => {
    for (const p of ALL) {
      const copy = joinPromptCopy(p);
      if (p === "none") expect(copy).toBeNull();
      else expect(copy && copy.length > 10).toBe(true);
    }
  });

  test("player copy avoids internal terms", () => {
    for (const p of ALL) {
      const copy = (joinPromptCopy(p) ?? "").toLowerCase();
      for (const word of ["competition", "session", "effective", "registrant"]) {
        expect(copy).not.toContain(word);
      }
    }
  });
});
