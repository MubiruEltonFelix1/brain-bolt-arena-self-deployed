import { describe, expect, test } from "bun:test";
import { leagueErrorMessage } from "@/lib/leagues/errors";

describe("leagueErrorMessage", () => {
  test("maps the stable server reasons to plain copy", () => {
    expect(leagueErrorMessage({ message: "league.code_invalid" })).toContain("doesn't match");
    expect(leagueErrorMessage({ message: "league.removed" })).toContain("removed you");
  });

  test("finds the reason inside a wrapped Postgres message", () => {
    expect(leagueErrorMessage({ message: "ERROR:  league.not_active (SQLSTATE P0001)" })).toContain(
      "Start the season",
    );
  });

  test("explains an empty quiz", () => {
    expect(
      leagueErrorMessage({ message: "Quiz is missing, archived, or has no playable questions" }),
    ).toContain("no playable questions");
  });

  test("leaves anything else to the shared classifier", () => {
    expect(leagueErrorMessage({ message: "Failed to fetch" })).toBeNull();
    expect(leagueErrorMessage({ message: "league.something_new" })).toBeNull();
    expect(leagueErrorMessage(null)).toBeNull();
  });
});
