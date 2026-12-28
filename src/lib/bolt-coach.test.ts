import { test, expect } from "bun:test";
import { coachPicks, recallHint, explain } from "./bolt-coach";
const items = ["Science", "Sport", "Science", "Art"].map((arena_category, i) => ({
  id: String(i),
  title: String(i),
  question_count: i + 3,
  arena_category,
}));
const rows = [20, 90, 95].map((accuracy_percentage, i) => ({
  quiz_id: i === 1 ? "1" : "0",
  session_id: "",
  accuracy_percentage,
}));
test("practice uses latest solo attempts and prioritises fresh quizzes in weaker topics", () => {
  const pick = coachPicks(items, [{ ...rows[2], session_id: "host" }, ...rows], [], "Practice")[0];
  expect(pick.q.id).toBe("2");
  expect(pick.reason).toContain("20%");
});
test("explore prioritises new subjects, quick play prioritises short rounds", () => {
  expect(coachPicks(items, rows, [], "Explore")[0].q.id).toBe("3");
  expect(coachPicks([...items].reverse(), rows, [], "Quick game")[0].q.id).toBe("0");
  expect(coachPicks([], [], [], "Practice")).toEqual([]);
  expect(coachPicks(items, [], ["1"], "Practice")[0].q.id).toBe("1");
});
test("recall hints mask single letters and preserve order", () => {
  expect(recallHint("A → Lake → 12")).toBe("• → L••• → 1•");
});
test("the local tutor only receives quiz text and key, and closes after inference", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
  let closed = false;
  let prompt = "";
  Object.defineProperty(globalThis, "LanguageModel", {
    configurable: true,
    value: {
      create: async () => ({
        prompt: async (input: string) => {
          prompt = input;
          return "Tip";
        },
        destroy: () => {
          closed = true;
        },
      }),
    },
  });
  try {
    const card = { question: "Which piece?", answer: "Knight", name: "PRIVATE" };
    expect(await explain(card, new AbortController().signal)).toBe("Tip");
    expect(prompt).toContain("Knight");
    expect(prompt).not.toContain("PRIVATE");
    expect(closed).toBe(true);
  } finally {
    if (previous) Object.defineProperty(globalThis, "LanguageModel", previous);
    else Reflect.deleteProperty(globalThis, "LanguageModel");
  }
});
