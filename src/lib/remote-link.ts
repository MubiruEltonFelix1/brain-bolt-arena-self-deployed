import { sanitizeReturnPath } from "./return-intent";

export function remotePath(room: string, code: string) {
  return sanitizeReturnPath("/remote/" + room + "/" + code);
}

// Rebuild a local destination. A scanned URL never controls the navigation origin.
export function readRemoteLink(value: string, origin: string) {
  try {
    const url = new URL(value.trim());
    if (url.origin !== origin || url.username || url.password || url.search) return null;
    const parts = url.pathname.split("/");
    if (parts.length === 4 && parts[1] === "remote" && !url.hash)
      return remotePath(parts[2], parts[3]);
    if (parts.length === 3 && parts[1] === "host" && url.hash.startsWith("#remote="))
      return remotePath(parts[2], url.hash.slice(8));
  } catch {}
  return null;
}
