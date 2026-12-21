import { describe, expect, test } from "bun:test";

import { NAV_ITEMS } from "./host-shell";

describe("navigation visibility", () => {
  const labels = NAV_ITEMS.map((i) => i.label);
  const destinations = NAV_ITEMS.map((i) => i.to);

  test("Arena is hidden from navigation", () => {
    expect(labels).not.toContain("Arena");
    expect(destinations).not.toContain("/arena");
  });

  test("Branding is hidden from navigation", () => {
    expect(labels).not.toContain("Branding");
    expect(destinations).not.toContain("/branding");
  });

  // Leagues were hidden while the feature was an unfinished MVP. With
  // registration, matchdays and the public league hub in place they are a
  // first-class destination again; they sit in the overflow on mobile so the
  // bar never wraps.
  test("Leagues is visible in navigation, in the mobile overflow", () => {
    const leagues = NAV_ITEMS.find((i) => i.to === "/leagues");
    expect(leagues?.label).toBe("Leagues");
    expect(leagues?.primary).toBe(false);
  });

  test("Competitions is hidden from navigation", () => {
    expect(labels).not.toContain("Competitions");
    expect(destinations).not.toContain("/competitions");
  });

  test("Settings is visible in navigation", () => {
    expect(labels).toContain("Settings");
    expect(destinations).toContain("/settings");
  });

  test("Dashboard and Profile remain visible", () => {
    expect(labels).toContain("Quizzes");
    expect(labels).toContain("Profile");
    expect(destinations).toContain("/dashboard");
    expect(destinations).toContain("/profile");
  });

  test("no empty navigation groups remain", () => {
    const primary = NAV_ITEMS.filter((i) => i.primary);
    const overflow = NAV_ITEMS.filter((i) => !i.primary);
    expect(primary.length).toBeGreaterThan(0);
    expect(overflow.length).toBeGreaterThan(0);
  });
});
