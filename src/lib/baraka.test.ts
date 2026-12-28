import { expect, test } from "bun:test";
import { correct, setlist, rounds, title, feature, sources } from "./baraka";
test("every round has three playable questions with a sourced reveal", () => {
  expect(setlist.length).toBe(rounds.length * 3);
  expect(setlist.length).toBe(feature.question_count);
  for (const q of setlist) {
    expect(correct(q, q.key)).toBe(true);
    expect(correct(q, [])).toBe(false);
    expect(sources[q.source][1]).toStartWith("https://");
    if (q.options.length) for (const k of q.key) expect(q.options).toContain(k);
    if (q.key.length > 1) expect(correct(q, [...q.key].reverse())).toBe(q.kind === "Pick two");
  }
  expect(correct(setlist[4], [" steps "])).toBe(true);
  expect(title(15)).toBe("Baraka Royalty");
  expect(title(14)).not.toBe(title(15));
});
