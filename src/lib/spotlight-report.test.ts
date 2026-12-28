import { test, expect } from "bun:test";
import { type Report, rate, timeline, reportCsv, totals } from "./spotlight-report";
const empty: Report = {
  version: 1,
  size: 15,
  totals: null,
  history: { started: 3, finished: 2, highest: 12 },
  items: [],
  daily: [],
  scores: [],
};
test("existing leaderboard entries never inflate tracked runs", () => {
  expect(totals(empty).plays).toBe(0);
  expect(rate(0, 0)).toBe("—");
  expect(rate(1, 3)).toBe("33.3%");
});
test("daily series crosses years and fills missing dates", () => {
  const rows = timeline(
    { ...empty, daily: [{ day: "2026-12-31", plays: 3, completed: 2 }] },
    "2027-01-01",
    7,
  );
  expect(rows.length).toBe(7);
  expect(rows[5].plays).toBe(3);
  expect(rows[6].plays).toBe(0);
});
test("CSV protects spreadsheet cells, quotes prompts and includes the edition", () => {
  const csv = reportCsv(
    {
      today: "2027-01-01",
      editions: [
        {
          ...empty,
          items: [
            { slide: 2, prompt: '=SUM(1,"2")', responses: 3, wins: 1, seconds: 2, timeouts: 1 },
          ],
        },
      ],
    },
    7,
  );
  expect(csv).toContain(`"1","3","'=SUM(1,""2"")"`);
  expect(csv).toContain('"33.3%"');
});

test("Rewind CSV names the right campaign", () => {
  const csv = reportCsv(
    { today: "2026-12-31", editions: [{ ...empty, maximum: 16 }] },
    30,
    "2026 Rewind",
  );
  expect(csv).toContain("2026 Rewind");
  expect(csv).not.toContain("Joshua Baraka");
});
