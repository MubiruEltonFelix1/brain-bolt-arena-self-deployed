import { test, expect } from "bun:test";
import { readRemoteLink, remotePath } from "./remote-link";
import { authSearch, sanitizeReturnPath } from "./return-intent";
const room = "23456789-abcd-4444-bbbb-123456789abc";
const token = "23456789-abcd-4444-bbbb-123456789def";
const origin = "https://brainboltarena.online";
const path = "/remote/" + room + "/" + token;
test("host authentication preserves the exact room and pairing code", () => {
  expect(remotePath(room, token)).toBe(path);
  expect(authSearch(path, "host").next).toBe(path);
  expect(sanitizeReturnPath("/remote")).toBe("/remote");
  expect(readRemoteLink(origin + path, origin)).toBe(path);
  expect(readRemoteLink(origin + "/host/" + room + "#remote=" + token, origin)).toBe(path);
});
test("scanner cannot redirect to other sites, player links or malformed room paths", () => {
  for (const url of [
    "https://example.org" + path,
    origin + "/join/123456",
    origin + path + "?next=/admin",
    origin + path + "#evil",
    origin + path + "/admin",
    origin + "/remote/" + room + "/bad",
    "123456",
  ])
    expect(readRemoteLink(url, origin)).toBeNull();
});
