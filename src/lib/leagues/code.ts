// League codes.
//
// One permanent code per league. It is the invite for a private league and
// the way into a league's live game. Codes are 8 characters from an alphabet
// with no 0/O/1/I, so they survive being read aloud or copied off a projector.
//
// Stored normalized (no prefix, no dashes, upper case); shown as LG-XXXX-XXXX
// so a league code can never be mistaken for a 6-digit Game PIN.
//
// normalizeLeagueCode MUST match public.normalize_league_code
// (supabase/migrations/20261221090000_league_foundation.sql).

export const LEAGUE_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const LEAGUE_CODE_LENGTH = 8;

const VALID = /^[2-9A-HJ-NP-Z]{8}$/;

/**
 * Drop everything that is not a letter or digit, upper-case, then drop a
 * leading "LG" only when what remains is exactly one code long (a code may
 * itself start with LG).
 */
export function normalizeLeagueCode(raw: string): string {
  const v = (raw ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return v.length === LEAGUE_CODE_LENGTH + 2 && v.startsWith("LG") ? v.slice(2) : v;
}

/** True for an already-normalized code. */
export function isValidLeagueCode(code: string): boolean {
  return VALID.test(code);
}

/** True when free-form input normalizes to a well-formed code. */
export function looksLikeLeagueCode(raw: string): boolean {
  return isValidLeagueCode(normalizeLeagueCode(raw));
}

/** Display form: LG-7KQ2-XMP4. Returns the input unchanged when it is not a code. */
export function formatLeagueCode(raw: string): string {
  const code = normalizeLeagueCode(raw);
  if (!isValidLeagueCode(code)) return raw;
  return `LG-${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Path of the code landing page, or null when the input is not a code. */
export function leagueCodePath(raw: string): string | null {
  const code = normalizeLeagueCode(raw);
  return isValidLeagueCode(code) ? `/leagues/join/${code}` : null;
}
