import { test, expect } from "bun:test";
import { read, preset, themes } from "./environment-config";
import { existsSync } from "node:fs";

test("Existing and unrecognised sessions use Bolt Island", () => {
  for (const value of [null, undefined, {}, { theme: "other" }])
    expect(read(value).theme).toBe("island");
});
test("All six room choices have a bundled background", () => {
  expect(themes).toHaveLength(6);
  for (const [key] of themes) {
    expect(read({ theme: key }).theme).toBe(key);
    expect(existsSync("public" + preset(key))).toBe(true);
  }
});
test("Custom room settings clamp dimming and reject external artwork", () => {
  const logo = "a0000000-0000-0000-0000-000000000000.webp";
  expect(
    read({
      theme: "custom",
      logo,
      photo: "https://example.com/p.png",
      accent: "invalid",
      dim: 120,
    }),
  ).toMatchObject({ photo: "", logo, accent: "#ffcc50", dim: 85 });
});
