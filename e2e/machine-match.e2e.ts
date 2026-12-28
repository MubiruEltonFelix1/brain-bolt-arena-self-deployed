import { test, expect } from "@playwright/test";
import packs from "../src/lib/machine-rounds.json" with { type: "json" };
import picks from "../src/lib/machine-picks.json" with { type: "json" };

for (const pack of packs) {
  test("Guest vs recorded model — " + pack.title, async ({ page }) => {
    const ai = picks[pack.id as keyof typeof picks];
    expect(ai).toHaveLength(pack.questions.length);
    await page.goto("/arena?tab=play");
    await page.getByText("Choose a round").click();
    await page.getByText(pack.title).click();
    let score = 0;
    for (const [i, [question, options, correct]] of pack.questions.entries()) {
      await expect(page.getByText(String(question), { exact: true })).toBeVisible();
      const choices = options as string[];
      expect(choices[ai[i]]).toBeTruthy();
      if (ai[i] === correct) score++;
      await page.getByRole("button", { name: choices[Number(correct)], exact: true }).click();
      await expect(page.getByText("AI chose " + choices[ai[i]], { exact: false })).toBeVisible();
      await page
        .getByRole("button", {
          name: i + 1 === pack.questions.length ? "See results" : "Next question",
        })
        .click();
    }
    await expect(
      page.getByText(
        `You answered ${pack.questions.length} of ${pack.questions.length} correctly. FLAN-T5 Small got ${score}.`,
      ),
    ).toBeVisible();
  });
}
