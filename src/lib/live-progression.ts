// Only a newly launched, explicitly opted-in game can arm a timer on Start.
// Reloads, previous host preferences and game history cannot arm it.
export function autoOnStart(controls: unknown, paired: boolean) {
  const c = controls as { auto?: unknown; explicitAuto?: unknown } | null;
  return !paired && c?.auto === true && c.explicitAuto === true;
}
export function nextPresentation(due: boolean, boardOpen: boolean, kind?: string) {
  return due && !boardOpen && kind !== "feedback" ? "board" : "next";
}

// A retry may reveal the current round, never advance it.
export function shouldReveal(state: {
  online: boolean;
  paused: boolean;
  reading: boolean;
  revealed: boolean;
  expired: boolean;
  players: number;
  answered: number;
}) {
  return (
    state.online &&
    !state.paused &&
    !state.reading &&
    !state.revealed &&
    (state.expired || (state.players > 0 && state.answered >= state.players))
  );
}
