import { expect, test } from "bun:test";
import { accountLinks, hostLinks, showBottomBar } from "./site-nav";

const guest = { signedIn: false, canHost: false, isAdmin: false };
const player = { ...guest, signedIn: true };
const host = { ...player, canHost: true };
const admin = { ...player, isAdmin: true };

test("guests keep public destinations without account links", () => {
  expect(accountLinks(guest).map((l) => l.to)).toEqual(["/", "/leagues"]);
  expect(hostLinks(guest)).toEqual([]);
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
test("the Host action respects hosting access", () => {
  expect(hostLinks(player)[0].to).toBe("/request-hosting");
  for (const viewer of [host, admin]) expect(hostLinks(viewer)[0].to).toBe("/dashboard");
});
test("mobile navigation avoids host controls and editor actions", () => {
  for (const path of ["/host/123", "/quizzes/123"]) expect(showBottomBar(path)).toBe(false);
  for (const path of ["/", "/arena", "/dashboard", "/create"])
    expect(showBottomBar(path)).toBe(true);
});
