import { describe, expect, test } from "bun:test";
import { mobilePrimary, navLinks, type NavViewer } from "./site-nav";

const guest: NavViewer = { signedIn: false, canHost: false, isAdmin: false };
const player: NavViewer = { signedIn: true, canHost: false, isAdmin: false };
const host: NavViewer = { signedIn: true, canHost: true, isAdmin: false };
const admin: NavViewer = { signedIn: true, canHost: false, isAdmin: true };

const paths = (v: NavViewer) => navLinks(v).map((l) => l.to);

describe("navLinks", () => {
  test("Play is always first and leads to the Game PIN page", () => {
    for (const v of [guest, player, host, admin]) {
      expect(navLinks(v)[0]).toEqual({ to: "/", label: "Play" });
    }
  });

  test("guests see Play and Leagues only", () => {
    expect(paths(guest)).toEqual(["/", "/leagues"]);
  });

  test("hosts see their quizzes; players are offered hosting", () => {
    expect(navLinks(host).find((l) => l.to === "/dashboard")?.label).toBe("Quizzes");
    expect(navLinks(player).find((l) => l.to === "/dashboard")?.label).toBe("Host");
  });

  test("signed-in viewers get Profile and Settings", () => {
    expect(paths(player)).toEqual(["/", "/dashboard", "/leagues", "/profile", "/settings"]);
  });

  test("Admin appears only for admins", () => {
    expect(paths(host)).not.toContain("/admin");
    expect(paths(admin)).toContain("/admin");
    expect(navLinks(admin).find((l) => l.to === "/dashboard")?.label).toBe("Quizzes");
  });

  test("hidden destinations stay out of navigation", () => {
    for (const v of [guest, player, host, admin]) {
      for (const hidden of ["/arena", "/branding", "/competitions"]) expect(paths(v)).not.toContain(hidden);
    }
  });
});

describe("mobilePrimary", () => {
  test("away from the Play page, Play is the one inline link", () => {
    for (const v of [guest, player, host]) {
      expect(mobilePrimary(v, "/dashboard")?.to).toBe("/");
      expect(mobilePrimary(v, "/leagues/abc")?.to).toBe("/");
    }
  });

  test("on the Play page it offers the next likely place", () => {
    expect(mobilePrimary(guest, "/")).toBeNull(); // Sign in button instead
    expect(mobilePrimary(player, "/")?.to).toBe("/profile");
    expect(mobilePrimary(host, "/")?.to).toBe("/dashboard");
    expect(mobilePrimary(admin, "/")?.to).toBe("/dashboard");
  });
});
