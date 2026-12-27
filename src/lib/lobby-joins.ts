export type Seat = {
  id: string;
  nickname: string;
  avatar_id: string | null;
  team_id: string | null;
  score: number;
  streak: number;
  confidence_streak: number;
  joined_at: string;
};
export function mergeSeats<T extends Pick<Seat, "id" | "score" | "nickname" | "avatar_id">>(
  current: T[],
  incoming: T[],
) {
  const byId = new Map(current.map((p) => [p.id, p]));
  for (const row of incoming) {
    const existing = byId.get(row.id);
    // A late roster read must never roll back a score from a newer answer event.
    byId.set(
      row.id,
      existing ? { ...existing, nickname: row.nickname, avatar_id: row.avatar_id } : row,
    );
  }
  return [...byId.values()];
}

// Some database versions broadcast only the seat ID. Bound reads to 32 UUIDs
// per request and flush on a fixed timer so continuous arrivals cannot starve it.
export function joinReceiver(
  read: (ids: string[]) => Promise<Seat[]>,
  apply: (seats: Seat[]) => void,
  resync: () => void,
  delay = 180,
) {
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const inFlight = new Set<string>();
  function schedule() {
    if (!stopped && pending.size && !inFlight.size) timer ??= setTimeout(flush, delay);
  }
  async function flush() {
    timer = undefined;
    const ids = Array.from(pending);
    pending.clear();
    for (const id of ids) inFlight.add(id);
    try {
      const seats: Seat[] = [];
      for (let i = 0; i < ids.length && !stopped; i += 32)
        seats.push(...(await read(ids.slice(i, i + 32))));
      if (stopped) return;
      const found = new Set(seats.map(s => s.id));
      if (seats.length) apply(seats);
      if (ids.some(id => !found.has(id))) resync();
    } catch {
      if (!stopped) resync();
    } finally {
      inFlight.clear();
      schedule();
    }
  }
  function receive(message: unknown) {
    if (stopped || !message || typeof message !== "object") return;
    const p = ("payload" in message ? message.payload : message) as Partial<Seat> & {
      participant_id?: string;
    };
    const id = p?.participant_id;
    if (typeof id !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) return;
    if (
      typeof p.nickname === "string" &&
      typeof p.avatar_id === "string" &&
      typeof p.joined_at === "string"
    ) {
      apply([
        {
          id,
          nickname: p.nickname,
          avatar_id: p.avatar_id,
          joined_at: p.joined_at,
          team_id: p.team_id ?? null,
          score: p.score ?? 0,
          streak: p.streak ?? 0,
          confidence_streak: p.confidence_streak ?? 0,
        },
      ]);
      return;
    }
    if (!inFlight.has(id)) pending.add(id);
    schedule();
  }
  return {
    receive,
    dispose() {
      stopped = true;
      clearTimeout(timer);
      pending.clear();
    },
  };
}
