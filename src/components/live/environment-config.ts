export const themes = [
  ["island", "Bolt Island", "#d2ff00"],
  ["music", "After Hours", "#ffb347"],
  ["earth", "Orbit", "#7deaff"],
  ["football", "Matchday", "#bdff66"],
  ["nature", "Highlands", "#ffe585"],
  ["custom", "Custom", "#ffcc50"],
];
export type Config = {
  source?: string;
  theme: string;
  accent: string;
  dim: number;
  event: string;
  photo: string;
  logo: string;
};
export const initial: Config = {
  theme: "island",
  accent: "#ffcc50",
  dim: 40,
  event: "",
  photo: "",
  logo: "",
};
export function read(raw: unknown): Config {
  const x = raw as Partial<Config> | null;
  if (!x || !themes.some((t) => t[0] === x.theme)) return initial;
  return {
    ...initial,
    theme: x.theme!,
    ...(typeof x.source === "string" && /^[a-f0-9-]{36}$/.test(x.source)
      ? { source: x.source }
      : {}),
    accent:
      typeof x.accent === "string" && /^#[a-f0-9]{6}$/i.test(x.accent) ? x.accent : initial.accent,
    dim: typeof x.dim === "number" ? Math.max(15, Math.min(85, x.dim)) : 40,
    event: typeof x.event === "string" ? x.event.slice(0, 40) : "",
    photo: typeof x.photo === "string" && /^[a-f0-9-]{36}[.]webp$/.test(x.photo) ? x.photo : "",
    logo: typeof x.logo === "string" && /^[a-f0-9-]{36}[.]webp$/.test(x.logo) ? x.logo : "",
  };
}
export function preset(key: string) {
  return key === "island"
    ? "/island.webp"
    : "/arena/photos/" + (key === "custom" ? "city" : key) + ".webp";
}
