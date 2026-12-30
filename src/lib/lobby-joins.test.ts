import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { crewId, crewImage, parseCrew } from "./crew";
import { joinReceiver, mergeSeats, type Seat } from "./lobby-joins";
const id = crypto.randomUUID();
const seat: Seat = {
  id,
  nickname: "Mochi",
  team_id: null,
  score: 0,
  streak: 0,
  confidence_streak: 0,
  joined_at: "2026-12-27",
  avatar_id: "crew1-512",
};
test("all crew combinations round trip and have WebP fallbacks", () => {
  for (let n = 0; n < 8; n++)
    for (let c = 0; c < 6; c++)
      for (let g = 0; g < 7; g++) {
        const code = crewId([n, c, g]);
        expect(parseCrew(code)).toEqual([n, c, g]);
        expect(readFileSync("public" + crewImage(code)).toString("ascii", 8, 12)).toBe("WEBP");
      }
  for (const invalid of ["owl", "crew1-804", "crew1-160", "crew1-000/..", null])
    expect(crewImage(invalid)).toBeNull();
});
test("live ID-only bursts hydrate in bounded batches, deduplicate and preserve scores", async () => {
  const calls: number[] = [];
  let roster: Seat[] = [{ ...seat, avatar_id: null, score: 450 }];
  const queue = joinReceiver(
    async (ids) => {
      calls.push(ids.length);
      return ids.map((id) => ({ ...seat, id }));
    },
    (rows) => {
      roster = mergeSeats(roster, rows);
    },
    () => {},
    1,
  );
  for (const uuid of [id, id, ...Array.from({ length: 99 }, () => crypto.randomUUID())])
    queue.receive({ payload: { participant_id: uuid } });
  await Bun.sleep(20);
  expect(calls).toEqual([32, 32, 32, 4]);
  expect(roster.length).toBe(100);
  expect(roster[0]).toMatchObject({ avatar_id: seat.avatar_id, score: 450 });
  queue.dispose();
});
test("enriched broadcasts skip reads and stale session callbacks are discarded", async () => {
  let count = 0;
  const queue = joinReceiver(
    async () => [seat],
    (rows) => (count += rows.length),
    () => {},
    1,
  );
  queue.receive({ ...seat, participant_id: id });
  expect(count).toBe(1);
  queue.receive({ participant_id: id });
  queue.dispose();
  await Bun.sleep(10);
  expect(count).toBe(1);
});
test("failed seat read requests authoritative resync", async () => {
  let recover = 0;
  const queue = joinReceiver(
    async () => {
      throw Error();
    },
    () => {},
    () => recover++,
    1,
  );
  queue.receive({ participant_id: id });
  await Bun.sleep(10);
  expect(recover).toBe(1);
  queue.dispose();
});

test("1,000 seats in overlapping bursts use one read at a time", async () => {
  const ids = Array.from({ length: 1000 }, () => crypto.randomUUID());
  let active = 0, peak = 0, refreshes = 0;
  const batches: number[] = [];
  let roster: Seat[] = [];
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let finish!: () => void;
  const done = new Promise<void>(resolve => { finish = resolve; });
  const queue = joinReceiver(async batch => {
    batches.push(batch.length);
    peak = Math.max(peak, ++active);
    await hold;
    active--;
    return batch.map(id => ({ ...seat, id }));
  }, rows => {
    roster = mergeSeats(roster, rows);
    if (roster.length === 1000) finish();
  }, () => refreshes++, 1);
  try {
    for (const id of ids.slice(0, 32)) queue.receive({ participant_id: id });
    await Bun.sleep(10);
    for (const id of ids) queue.receive({ payload: { participant_id: id } });
    await Bun.sleep(10);
    release();
    await done;
    expect(peak).toBe(1);
    expect(batches.length).toBe(32);
    expect(Math.max(...batches)).toBe(32);
    expect(new Set(roster.map(s => s.id))).toEqual(new Set(ids));
    expect(refreshes).toBe(0);
  } finally {
    release();
    queue.dispose();
  }
});

test("missing seats trigger one refresh", async () => {
  let refreshes = 0;
  const queue = joinReceiver(async () => [], () => {}, () => refreshes++, 1);
  queue.receive({ participant_id: id });
  queue.receive({ participant_id: crypto.randomUUID() });
  await Bun.sleep(15);
  queue.dispose();
  expect(refreshes).toBe(1);
});
