import { expect, test } from "bun:test";
import { sanitizeReturnPath } from "@/lib/return-intent";
import { accountLinks, showBottomBar } from "./site-nav";

const guest = { signedIn: false, canHost: false, isAdmin: false };
const player = { ...guest, signedIn: true };
const host = { ...player, canHost: true };
const admin = { ...player, isAdmin: true };

test("guests keep public destinations without account links", () => {
  expect(accountLinks(guest).map((l) => l.to)).toEqual(["/", "/leagues"]);
});
test("profile and settings stay available to all signed-in users", () => {
  for (const viewer of [player, host, admin])
    expect(accountLinks(viewer).map((l) => l.to)).toEqual(
      expect.arrayContaining(["/profile", "/settings"]),
    );
});
test("only signed-in admins see administration", () => {
  for (const viewer of [guest, player, host, { ...guest, isAdmin: true }, admin])
    expect(accountLinks(viewer).some((l) => l.to === "/admin")).toBe(
      viewer.signedIn && viewer.isAdmin,
    );
});
test("mobile navigation avoids host controls and editor actions", () => {
  for (const path of ["/host/123", "/quizzes/123"]) expect(showBottomBar(path)).toBe(false);
  for (const path of ["/", "/arena", "/dashboard", "/hosting", "/create"])
    expect(showBottomBar(path)).toBe(true);
});
test("both workspaces can resume after authentication", () => {
  for (const path of ["/hosting", "/dashboard"]) expect(sanitizeReturnPath(path)).toBe(path);
  expect(sanitizeReturnPath("/hosting/unknown")).toBeNull();
});
