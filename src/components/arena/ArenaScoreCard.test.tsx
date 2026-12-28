import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ShareCardVisual } from "@/components/ShareResultCard";
import { cover } from "@/lib/arena-discovery";
import challenges from "@/lib/challenge-covers.json";

test("solo export shows the chosen portrait and challenge QR without a fake placing", () => {
  const card = renderToStaticMarkup(
    <ShareCardVisual
      innerRef={{ current: null }}
      data={{
        quizTitle: "Chess",
        nickname: "Guest",
        score: 500,
        correct: 1,
        totalQuestions: 2,
        longestStreak: 1,
        arena: {
          avatar: "crew1-202",
          comparison: "You beat 50% of 2 other players",
          url: "https://example.org/arena/test",
        },
      }}
    />,
  );
  expect(card).toContain("I beat 50% of 2 other players");
  expect(card).toContain("/crew/202.webp");
  expect(card).toContain("<svg");
  expect(card).not.toContain("0th");
});

test("each new challenge resolves to its own local cover", async () => {
  expect(Object.keys(challenges)).toHaveLength(9);
  expect(new Set(Object.values(challenges)).size).toBe(Object.keys(challenges).length);
  for (const [id, path] of Object.entries(challenges)) {
    expect(cover(id, "Renamed")).toBe(path);
    expect(await Bun.file("public" + path).exists()).toBe(true);
  }
});
