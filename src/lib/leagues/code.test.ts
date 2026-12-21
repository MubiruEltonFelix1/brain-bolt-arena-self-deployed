// League codes must normalize exactly like public.normalize_league_code, or a
// code that looks right on screen would fail to resolve on the server.

import { describe, expect, test } from "bun:test";
import {
  LEAGUE_CODE_ALPHABET,
  formatLeagueCode,
  isValidLeagueCode,
  leagueCodePath,
  looksLikeLeagueCode,
  normalizeLeagueCode,
} from "@/lib/leagues/code";

describe("normalizeLeagueCode", () => {
  test("accepts the display form", () => {
    expect(normalizeLeagueCode("LG-7KQ2-XMP4")).toBe("7KQ2XMP4");
  });

  test("ignores case, spaces and dashes", () => {
    expect(normalizeLeagueCode("lg 7kq2 xmp4")).toBe("7KQ2XMP4");
    expect(normalizeLeagueCode(" 7kq2-xmp4 ")).toBe("7KQ2XMP4");
  });

  test("only strips LG when it is a prefix in front of a full code", () => {
    // A bare 8-character code that starts with LG is a real code.
    expect(normalizeLeagueCode("LG2345AB")).toBe("LG2345AB");
    expect(normalizeLeagueCode("LGLG2345AB")).toBe("LG2345AB");
  });

  test("handles empty input", () => {
    expect(normalizeLeagueCode("")).toBe("");
  });
});

describe("validation", () => {
  test("the alphabet has 32 characters and excludes ambiguous ones", () => {
    expect(LEAGUE_CODE_ALPHABET).toHaveLength(32);
    for (const ch of ["0", "O", "1", "I"]) expect(LEAGUE_CODE_ALPHABET).not.toContain(ch);
  });

  test("every alphabet character is valid", () => {
    for (const ch of LEAGUE_CODE_ALPHABET) {
      expect(isValidLeagueCode(ch.repeat(8))).toBe(true);
    }
  });

  test("rejects ambiguous characters, wrong lengths and game PINs", () => {
    expect(isValidLeagueCode("7KQ2XMP0")).toBe(false);
    expect(isValidLeagueCode("7KQ2XMPO")).toBe(false);
    expect(isValidLeagueCode("7KQ2XMP")).toBe(false);
    expect(looksLikeLeagueCode("351208")).toBe(false);
    expect(looksLikeLeagueCode("lg-7kq2-xmp4")).toBe(true);
  });
});

describe("display and links", () => {
  test("formats as LG-XXXX-XXXX", () => {
    expect(formatLeagueCode("7kq2xmp4")).toBe("LG-7KQ2-XMP4");
  });

  test("leaves non-codes untouched", () => {
    expect(formatLeagueCode("hello")).toBe("hello");
  });

  test("builds the landing path from any accepted form", () => {
    expect(leagueCodePath("LG-7KQ2-XMP4")).toBe("/leagues/join/7KQ2XMP4");
    expect(leagueCodePath("nope")).toBeNull();
  });
});
