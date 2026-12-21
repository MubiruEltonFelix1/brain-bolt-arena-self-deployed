import { describe, expect, test } from "bun:test";
import { parseAdminSearch, sectionSearch, isSectionKey, SECTIONS } from "./types";
import {
  formatDuration,
  formatHour,
  formatMs,
  formatNumber,
  formatPercent,
  formatUsd,
  humanize,
  pctChange,
  plural,
  timeAgo,
} from "./format";

const UUID = "3f2b8c1e-9a4d-4e5f-8a7b-1c2d3e4f5a6b";

describe("parseAdminSearch (untrusted URL params)", () => {
  test("keeps a valid implemented section", () => {
    expect(parseAdminSearch({ section: "users" })).toEqual({ section: "users" });
    expect(parseAdminSearch({ section: "featured-quizzes" })).toEqual({
      section: "featured-quizzes",
    });
  });

  test("drops unknown, unimplemented and non-string sections", () => {
    expect(parseAdminSearch({ section: "nope" })).toEqual({});
    expect(parseAdminSearch({ section: "audit" })).toEqual({});
    expect(parseAdminSearch({ section: 42 })).toEqual({});
    expect(parseAdminSearch({ section: "__proto__" })).toEqual({});
    expect(parseAdminSearch({ section: "toString" })).toEqual({});
  });

  test("overview is the default and is omitted from the URL", () => {
    expect(parseAdminSearch({ section: "overview" })).toEqual({});
    expect(sectionSearch("overview")).toEqual({});
    expect(sectionSearch("live")).toEqual({ section: "live" });
  });

  test("campaign is kept only on the email section and only as a uuid", () => {
    expect(parseAdminSearch({ section: "email", campaign: UUID })).toEqual({
      section: "email",
      campaign: UUID,
    });
    expect(parseAdminSearch({ section: "users", campaign: UUID })).toEqual({ section: "users" });
    expect(parseAdminSearch({ section: "email", campaign: "1; drop table" })).toEqual({
      section: "email",
    });
  });

  test("every section key round-trips through isSectionKey", () => {
    for (const key of Object.keys(SECTIONS)) expect(isSectionKey(key)).toBe(true);
    expect(isSectionKey("hasOwnProperty")).toBe(false);
  });
});

describe("format helpers", () => {
  test("null-safe formatting renders an em dash", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");
    expect(formatUsd(null)).toBe("—");
    expect(formatMs(Number.NaN)).toBe("—");
    expect(formatDuration(null)).toBe("—");
  });

  test("numbers, money and durations", () => {
    expect(formatNumber(1234.4)).toBe((1234).toLocaleString());
    expect(formatPercent(66.666, 1)).toBe("66.7%");
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.0042)).toBe("$0.0042");
    expect(formatUsd(12.5)).toBe("$12.50");
    expect(formatMs(850)).toBe("850ms");
    expect(formatMs(4200)).toBe("4.2s");
    expect(formatDuration(320)).toBe("5m 20s");
    expect(formatHour(7)).toBe("07:00");
  });

  test("pctChange has no baseline when previous is zero", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(15, 10)).toBe(50);
    expect(pctChange(5, 10)).toBe(-50);
  });

  test("timeAgo buckets", () => {
    const now = Date.UTC(2026, 0, 10, 12, 0, 0);
    expect(timeAgo(now - 2_000, now)).toBe("just now");
    expect(timeAgo(now - 30_000, now)).toBe("30s ago");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5m ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(timeAgo(now - 3 * 86_400_000, now)).toBe("3d ago");
    expect(timeAgo(null, now)).toBe("—");
  });

  test("humanize and plural", () => {
    expect(humanize("ai.generate_questions")).toBe("Generate questions");
    expect(humanize("multiple_choice")).toBe("Multiple choice");
    expect(humanize(null)).toBe("—");
    expect(plural(1, "game")).toBe("1 game");
    expect(plural(3, "quiz", "quizzes")).toBe("3 quizzes");
  });
});
