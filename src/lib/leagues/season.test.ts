import { describe, expect, test } from "bun:test";
import { finalPlacementLabel, seasonDateLabel, seasonPodium } from "@/lib/leagues/season";

describe("seasonPodium", () => {
  test("returns the top three in order", () => {
    const rows = [4, 2, 1, 3].map((standing_position) => ({ standing_position }));
    expect(seasonPodium(rows).map((r) => r.standing_position)).toEqual([1, 2, 3]);
  });

  test("handles short tables", () => {
    expect(seasonPodium([{ standing_position: 1 }])).toHaveLength(1);
    expect(seasonPodium([])).toEqual([]);
  });
});

describe("finalPlacementLabel", () => {
  test("crowns the champion only once the season is over", () => {
    expect(finalPlacementLabel(1, "completed")).toBe("Champion");
    expect(finalPlacementLabel(1, "active")).toBe("1st");
  });

  test("labels other final positions", () => {
    expect(finalPlacementLabel(2, "completed")).toBe("Finished 2nd");
    expect(finalPlacementLabel(11, "completed")).toBe("Finished 11th");
  });

  test("registered players without games", () => {
    expect(finalPlacementLabel(null, "active")).toBe("No games yet");
    expect(finalPlacementLabel(null, "completed")).toBe("No games yet");
  });
});

describe("seasonDateLabel", () => {
  test("uses past or future wording", () => {
    expect(seasonDateLabel("2026-03-03", "completed")).toMatch(/^Ended /);
    expect(seasonDateLabel("2026-03-03", "active")).toMatch(/^Ends /);
  });

  test("returns null without a usable date", () => {
    expect(seasonDateLabel(null, "active")).toBeNull();
    expect(seasonDateLabel("nope", "active")).toBeNull();
  });
});
