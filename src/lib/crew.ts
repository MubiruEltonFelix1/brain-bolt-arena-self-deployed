export const crewNames = [
  "Spark",
  "Zuri",
  "Turbo",
  "Blaze",
  "Echo",
  "Mochi",
  "Frost",
  "Dash",
] as const;
export const crewColors = ["Original", "Mint", "Violet", "Gold", "Coral", "Blue"] as const;
export const crewGear = [
  "None",
  "Shades",
  "Crown",
  "Scarf",
  "Hoodie",
  "Headphones",
  "Glasses",
] as const;
export type Look = [number, number, number];
export const crewKey = "bolt.crew.v1";
export function crewId(look: Look) {
  return "crew1-" + look.join("");
}
export function parseCrew(id?: string | null): Look | null {
  return typeof id === "string" && /^crew1-[0-7][0-5][0-6]$/.test(id)
    ? (id.slice(6).split("").map(Number) as Look)
    : null;
}
export function crewImage(id?: string | null) {
  const look = parseCrew(id);
  return look ? "/crew/" + look.join("") + ".webp" : null;
}
export function loadCrew() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(crewKey) ?? "null");
    if (
      Array.isArray(saved) &&
      saved.length === 3 &&
      saved.every((v) => Number.isInteger(v) && v >= 0 && v < 10)
    ) {
      const id = crewId(saved as Look);
      if (parseCrew(id)) return id;
    }
  } catch {
    /* A blocked storage API must never prevent joining. */
  }
  return "crew1-000";
}
export function rememberCrew(id: string) {
  const look = parseCrew(id);
  if (look)
    try {
      localStorage.setItem(crewKey, JSON.stringify(look));
    } catch {
      /* session identity is stored independently */
    }
}

// Cosmetic unlocks belong to this browser, including guest players.
const gamesKey = "bolt.live.completed";
export function completedGames(session?: string) {
  try {
    const ids = JSON.parse(localStorage.getItem(gamesKey) ?? "[]");
    if (!Array.isArray(ids)) return 0;
    if (session && ids.length < 3 && !ids.includes(session)) {
      ids.push(session);
      localStorage.setItem(gamesKey, JSON.stringify(ids));
    }
    return ids.length;
  } catch {
    return 0;
  }
}
