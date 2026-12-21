import { describe, expect, test } from "bun:test";
import { registrationAction, type RegistrationViewer } from "@/lib/leagues/registration";

const base: RegistrationViewer = {
  signedIn: true,
  isOwner: false,
  status: null,
  registrationOpen: true,
  requiresCode: false,
};

describe("registrationAction", () => {
  test("an open public league offers registration to a signed-in player", () => {
    expect(registrationAction(base)).toBe("register");
  });

  test("guests are asked to sign in first", () => {
    expect(registrationAction({ ...base, signedIn: false })).toBe("sign-in");
  });

  test("the host manages instead of registering", () => {
    expect(registrationAction({ ...base, isOwner: true, status: "active" })).toBe("owner");
  });

  test("a registered player stays registered even after registration closes", () => {
    expect(registrationAction({ ...base, status: "active", registrationOpen: false })).toBe(
      "registered",
    );
  });

  test("a removed player cannot register again", () => {
    expect(registrationAction({ ...base, status: "removed" })).toBe("removed");
  });

  test("a withdrawn player can register again while the season is open", () => {
    expect(registrationAction({ ...base, status: "withdrawn" })).toBe("register");
    expect(registrationAction({ ...base, status: "withdrawn", registrationOpen: false })).toBe(
      "closed",
    );
  });

  test("closed seasons say so before asking a guest to sign in", () => {
    expect(registrationAction({ ...base, signedIn: false, registrationOpen: false })).toBe(
      "closed",
    );
  });

  test("private leagues need the code", () => {
    expect(registrationAction({ ...base, requiresCode: true })).toBe("code-required");
  });
});
