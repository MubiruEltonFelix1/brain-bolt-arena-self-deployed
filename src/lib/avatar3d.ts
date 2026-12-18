// Procedural 3D avatar presets for the Brain Bolt lobby.
//
// Every preset is rendered from shared Three.js primitives (heads, torsos,
// limbs, accessories) — no external GLB assets, so the lobby never depends on
// missing model files. The ids live in the same approved catalog the
// `join_session` RPC accepts, so any client pick is validated against this
// list. Arbitrary client-provided asset paths are never accepted.

export type Avatar3dAccessory =
  "none" | "cap" | "headphones" | "bow" | "goggles" | "headband" | "bandana";
export type Avatar3dBuild = "slight" | "average" | "stout";

export type Avatar3dPreset = {
  id: string;
  name: string;
  tagline: string;
  /** Base skin tone (oklch / hex). */
  skin: string;
  hair: string;
  clothes: string;
  clothesSecondary: string;
  accent: string;
  accessory: Avatar3dAccessory;
  build: Avatar3dBuild;
};

export const BRAND = {
  volt: "#CCFF00",
  "pink-shock": "#FF2D55",
  "cyan-jolt": "#22D3EE",
  "amber-spark": "#F59E0B",
} as const;

export const AVATARS3D: Avatar3dPreset[] = [
  {
    id: "spark",
    name: "Spark",
    tagline: "The quick one",
    skin: "oklch(0.72 0.018 40)",
    hair: "#F59E0B",
    clothes: "#0B1120",
    clothesSecondary: "#1E293B",
    accent: BRAND.volt,
    accessory: "headband",
    build: "slight",
  },
  {
    id: "volt",
    name: "Volt",
    tagline: "High voltage",
    skin: "oklch(0.7 0.015 30)",
    hair: "#1E293B",
    clothes: "#111827",
    clothesSecondary: BRAND.volt,
    accent: BRAND.volt,
    accessory: "goggles",
    build: "average",
  },
  {
    id: "nova",
    name: "Nova",
    tagline: "Bright and bold",
    skin: "oklch(0.88 0.025 60)",
    hair: "#FBBF24",
    clothes: "#7C3AED",
    clothesSecondary: "#A855F7",
    accent: BRAND["pink-shock"],
    accessory: "bow",
    build: "slight",
  },
  {
    id: "cyber",
    name: "Cyber",
    tagline: "Neon nights",
    skin: "oklch(0.68 0.012 25)",
    hair: "#06B6D4",
    clothes: "#020617",
    clothesSecondary: "#0F172A",
    accent: BRAND["cyan-jolt"],
    accessory: "headphones",
    build: "average",
  },
  {
    id: "zenith",
    name: "Zenith",
    tagline: "Cool under pressure",
    skin: "oklch(0.75 0.02 50)",
    hair: "#374151",
    clothes: "#1E293B",
    clothesSecondary: "#334155",
    accent: BRAND["cyan-jolt"],
    accessory: "none",
    build: "stout",
  },
  {
    id: "ember",
    name: "Ember",
    tagline: "Fierce finisher",
    skin: "oklch(0.7 0.03 35)",
    hair: "#B91C1C",
    clothes: "#7F1D1D",
    clothesSecondary: "#450A0A",
    accent: BRAND["amber-spark"],
    accessory: "bandana",
    build: "average",
  },
  {
    id: "orbit",
    name: "Orbit",
    tagline: "Out of this world",
    skin: "oklch(0.8 0.015 45)",
    hair: "#8B5CF6",
    clothes: "#0B1120",
    clothesSecondary: "#4C1D95",
    accent: "#C084FC",
    accessory: "goggles",
    build: "slight",
  },
  {
    id: "flux",
    name: "Flux",
    tagline: "Always moving",
    skin: "oklch(0.66 0.014 30)",
    hair: "#EF4444",
    clothes: "#111827",
    clothesSecondary: "#DC2626",
    accent: BRAND.volt,
    accessory: "cap",
    build: "average",
  },
  {
    id: "prism",
    name: "Prism",
    tagline: "Splits the difference",
    skin: "oklch(0.78 0.022 55)",
    hair: "#06B6D4",
    clothes: "#7C3AED",
    clothesSecondary: "#0891B2",
    accent: "#22D3EE",
    accessory: "headband",
    build: "slight",
  },
  {
    id: "titan",
    name: "Titan",
    tagline: "Built for the arena",
    skin: "oklch(0.72 0.018 40)",
    hair: "#1F2937",
    clothes: "#374151",
    clothesSecondary: "#111827",
    accent: BRAND["amber-spark"],
    accessory: "none",
    build: "stout",
  },
  {
    id: "echo",
    name: "Echo",
    tagline: "Quietly dangerous",
    skin: "oklch(0.82 0.02 50)",
    hair: "#6B7280",
    clothes: "#0F172A",
    clothesSecondary: "#334155",
    accent: "#C084FC",
    accessory: "bow",
    build: "slight",
  },
  {
    id: "blaze",
    name: "Blaze",
    tagline: "Lights it up",
    skin: "oklch(0.7 0.028 40)",
    hair: "#F97316",
    clothes: "#7C2D12",
    clothesSecondary: "#C2410C",
    accent: BRAND["pink-shock"],
    accessory: "bandana",
    build: "average",
  },
  {
    id: "drift",
    name: "Drift",
    tagline: "Goes with the flow",
    skin: "oklch(0.76 0.016 45)",
    hair: "#0EA5E9",
    clothes: "#1E293B",
    clothesSecondary: "#0284C7",
    accent: BRAND["cyan-jolt"],
    accessory: "headphones",
    build: "average",
  },
  {
    id: "vanta",
    name: "Vanta",
    tagline: "Stealth mode",
    skin: "oklch(0.64 0.012 25)",
    hair: "#000000",
    clothes: "#000000",
    clothesSecondary: "#111827",
    accent: BRAND.volt,
    accessory: "cap",
    build: "stout",
  },
];

export const AVATARS3D_BY_ID: Record<string, Avatar3dPreset> = Object.fromEntries(
  AVATARS3D.map((a) => [a.id, a]),
);

/**
 * Resolve a 3D avatar preset by id. Falls back to a deterministic pick based
 * on a seed (e.g. participant id) so legacy records without an avatar_id still
 * render a stable avatar.
 */
export function resolveAvatar3d(id?: string | null, seed?: string | null): Avatar3dPreset {
  if (id && AVATARS3D_BY_ID[id]) return AVATARS3D_BY_ID[id];
  if (seed && seed.length > 0) {
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
    return AVATARS3D[Math.abs(h) % AVATARS3D.length];
  }
  return AVATARS3D_BY_ID[AVATARS3D[0].id];
}
