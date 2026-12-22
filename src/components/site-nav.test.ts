import { describe, expect, test } from "bun:test";
import { mobilePrimary, navLinks, type NavViewer } from "./site-nav";

const guest: NavViewer = { signedIn: false, canHost: false, isAdmin: false };
const player: NavViewer = { signedIn: true, canHost: false, isAdmin: false };
const host: NavViewer = { signedIn: true, canHost: true, isAdmin: false };
const admin: NavViewer = { signedIn: true, canHost: false, isAdmin: true };

const paths = (v: NavViewer) => navLinks(v).map((l) => l.to);

describe("navLinks", () => {
  test("player destinations come first: Play, Arena, Leagues", () => {
    for (const v of [guest, player, host, admin]) {
      expect(paths(v).slice(0, 3)).toEqual(["/", "/arena", "/leagues"]);
      expect(navLinks(v)[0].label).toBe("Play");
    }
  });

  test("guests see only the player destinations", () => {
    expect(paths(guest)).toEqual(["/", "/arena", "/leagues"]);
  });

  test("the host workspace is 'My quizzes', never just 'Quizzes'", () => {
    expect(navLinks(host).find((l) => l.to === "/dashboard")?.label).toBe("My quizzes");
    expect(navLinks(admin).find((l) => l.to === "/dashboard")?.label).toBe("My quizzes");
    expect(navLinks(player).find((l) => l.to === "/dashboard")?.label).toBe("Host");
    for (const v of [guest, player, host, admin]) {
      expect(navLinks(v).some((l) => l.label === "Quizzes")).toBe(false);
    }
  });

  test("signed-in viewers get Profile and Settings", () => {
    expect(paths(player)).toEqual(["/", "/arena", "/leagues", "/dashboard", "/profile", "/settings"]);
  });

  test("Admin appears only for admins", () => {
    expect(paths(host)).not.toContain("/admin");
    expect(paths(admin)).toContain("/admin");
  });

  test("hidden destinations stay out of navigation", () => {
    for (const v of [guest, player, host, admin]) {
      for (const hidden of ["/branding", "/competitions"]) expect(paths(v)).not.toContain(hidden);
    }
  });
});

describe("mobilePrimary", () => {
  test("away from the Play page, Play is the one inline link", () => {
    for (const v of [guest, player, host]) {
      expect(mobilePrimary(v, "/dashboard")?.to).toBe("/");
      expect(mobilePrimary(v, "/arena")?.to).toBe("/");
    }
  });

  test("on the Play page, signed-in viewers get Arena; guests get Sign in", () => {
    expect(mobilePrimary(guest, "/")).toBeNull();
    expect(mobilePrimary(player, "/")?.to).toBe("/arena");
    expect(mobilePrimary(host, "/")?.to).toBe("/arena");
  });
});
