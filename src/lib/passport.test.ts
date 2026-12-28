import { expect, test } from "bun:test";
import { passport, type PassportRun } from "./passport";
const run: PassportRun = {
  id: "1",
  quiz_id: "q",
  session_id: "",
  final_rank: 0,
  total_participants: 1,
  final_score: 150,
  accuracy_percentage: 80,
  category: "Sport",
  quiz_title: "Chess",
  completed_at: "1970-01-03T12:00:00Z",
};
test("solo streak, latest attempt per quiz and missing categories", () => {
  const result = passport(
    [
      run,
      { ...run, id: "2", accuracy_percentage: 20, completed_at: "1970-01-02T00:00:00Z" },
      { ...run, id: "3", category: " sport ", quiz_id: "q2", accuracy_percentage: 100 },
      { ...run, id: "4", category: null, quiz_id: "q3" },
    ],
    3,
  );
  expect(result.streak).toBe(2);
  expect(result.rating).toBeNull();
  expect(result.topics).toEqual([{ name: "Sport", sum: 180, count: 2, accuracy: 90 }]);
});
test("rating uses at most 20 distinct ranked games and includes last place", () => {
  const match = { ...run, session_id: "s", final_rank: 2, total_participants: 3 };
  const games = Array.from({ length: 20 }, (_, i) => ({ ...match, id: String(i) }));
  expect(passport([...games, match, { ...match, id: "old", final_rank: 1 }]).rating).toBe(50);
  expect(passport([{ ...match, final_rank: 3 }]).rating).toBe(0);
  expect(passport([{ ...match, final_rank: 1 }]).rating).toBe(100);
  expect(passport([]).topics).toEqual([]);
});
