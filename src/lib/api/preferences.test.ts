import { describe, expect, test } from "bun:test";

import {
  DEFAULT_PREFS,
  PREF_KEYS,
  isPrefKey,
  type PrefKey,
} from "./preferences.functions";

describe("preference keys", () => {
  test("PREF_KEYS contains the expected closed set", () => {
    expect(PREF_KEYS).toEqual([
      "sound_effects",
      "background_music",
      "reduced_motion",
      "theme",
    ]);
  });

  test("isPrefKey accepts valid keys", () => {
    expect(isPrefKey("sound_effects")).toBe(true);
    expect(isPrefKey("background_music")).toBe(true);
    expect(isPrefKey("reduced_motion")).toBe(true);
    expect(isPrefKey("theme")).toBe(true);
  });

  test("isPrefKey rejects invalid keys", () => {
    expect(isPrefKey("")).toBe(false);
    expect(isPrefKey("not_a_pref")).toBe(false);
    expect(isPrefKey(null)).toBe(false);
    expect(isPrefKey(42)).toBe(false);
  });

  test("every PrefKey has a default value", () => {
    for (const key of PREF_KEYS) {
      expect(key in DEFAULT_PREFS).toBe(true);
    }
  });

  test("default preference values are sensible", () => {
    expect(DEFAULT_PREFS.sound_effects).toBe(true);
    expect(DEFAULT_PREFS.background_music).toBe(false);
    expect(DEFAULT_PREFS.reduced_motion).toBe(false);
    expect(DEFAULT_PREFS.theme).toBe("system");
  });
});
