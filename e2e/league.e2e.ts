import { expect, test, type Page } from "@playwright/test";
import {
  adminClient,
  cleanupLeakedTestUsers,
  seedFinishedLeagueGame,
  seedLeagueSeason,
  type LeagueSeed,
  type SeasonUser,
} from "./seed";

/**
 * One individual-league season, end to end against the real app and database:
 * public page, registration, private league code, both standings views, the
 * season ending with a champion, and a host starting a matchday.
 *
 * Serial on purpose: later steps read the registrations earlier steps made.
 */

async function signIn(page: Page, user: SeasonUser) {
  await page.locator('input[type="email"]').fill(user.email);
  await page.locator('input[type="password"]').fill(user.password);
  await page.getByRole("button", { name: /^sign in( to host)?$/i }).click();
}

function yourPlace(page: Page) {
  return page.getByRole("region", { name: /your place in this league/i });
}

test.describe.serial("individual league season", () => {
  let seed: LeagueSeed;

  test.beforeAll(async () => {
    seed = await seedLeagueSeason();
  });

  test.afterAll(async () => {
    await seed?.cleanup();
    await cleanupLeakedTestUsers();
  });

  test("a signed-out visitor can open a public league but not a private one", async ({ page }) => {
    await page.goto(`/leagues/${seed.publicLeagueId}`);
    await expect(page.getByRole("heading", { level: 1, name: /public league/i })).toBeVisible();
    await expect(
      yourPlace(page).getByRole("button", { name: /sign in to register/i }),
    ).toBeVisible();

    await page.goto(`/leagues/${seed.privateLeagueId}`);
    await expect(page.getByText(/league not found/i)).toBeVisible();
  });

  test("a player signs in from the league page and registers", async ({ page }) => {
    await page.goto(`/leagues/${seed.publicLeagueId}`);
    await yourPlace(page)
      .getByRole("button", { name: /sign in to register/i })
      .click();
    await expect(page).toHaveURL(/\/auth\?/);
    await signIn(page, seed.alice);
    await expect(page).toHaveURL(new RegExp(`/leagues/${seed.publicLeagueId}$`));

    await yourPlace(page)
      .getByRole("button", { name: /^register$/i })
      .click();
    await expect(yourPlace(page).getByText(/you're registered/i)).toBeVisible();

    const { data } = await adminClient()
      .from("league_registrations")
      .select("status")
      .eq("league_id", seed.publicLeagueId)
      .eq("profile_id", seed.alice.id);
    expect(data).toEqual([{ status: "active" }]);
  });

  test("a player joins a private league with its code from the hub", async ({ page }) => {
    const typed = `lg-${seed.privateCode.slice(0, 4)}-${seed.privateCode.slice(4)}`.toLowerCase();
    await page.goto("/leagues");
    await expect(page).toHaveURL(/\/arena\?tab=leagues$/);
    const tabs = page.getByRole("navigation", { name: "Arena sections" });
    await expect(tabs.locator('a[aria-current="page"]')).toHaveText(["Leagues"]);
    await page.getByLabel("League code").fill(typed);
    await page.getByRole("button", { name: /find league/i }).click();
    await expect(page).toHaveURL(new RegExp(`/leagues/join/${seed.privateCode}$`));
    await expect(page.getByRole("heading", { level: 1, name: /private league/i })).toBeVisible();

    await page.getByRole("button", { name: /sign in to register/i }).click();
    await signIn(page, seed.bob);
    await expect(page).toHaveURL(new RegExp(`/leagues/join/${seed.privateCode}$`));
    await page.getByRole("button", { name: /^register$/i }).click();

    await expect(page).toHaveURL(new RegExp(`/leagues/${seed.privateLeagueId}$`));
    await expect(yourPlace(page).getByText(/you're registered/i)).toBeVisible();
  });

  test("standings show all players by default and the official table on request", async ({
    page,
  }) => {
    // Game 1: Bob (not registered here) wins, a guest is 2nd, Alice 3rd.
    // Game 2: Alice wins, Bob 2nd.
    await seedFinishedLeagueGame(seed, seed.publicLeagueId, [
      { user: seed.bob, score: 1500 },
      null,
      { user: seed.alice, score: 900 },
    ]);
    await seedFinishedLeagueGame(seed, seed.publicLeagueId, [
      { user: seed.alice, score: 1200 },
      { user: seed.bob, score: 1000 },
    ]);

    await page.goto(`/leagues/${seed.publicLeagueId}`);
    const standings = page.getByRole("region", { name: "Standings", exact: true });
    const row = (name: string) => standings.getByRole("listitem").filter({ hasText: name });

    // All players (default), points 10/7/5/1: Bob 10 + 7 = 17, Alice 5 + 10 = 15.
    await expect(standings.getByRole("button", { name: /all players/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(row("E2E Bob")).toContainText("17");
    await expect(row("E2E Bob")).toContainText(/unregistered/i);
    await expect(row("E2E Alice")).toContainText("15");

    // Official: only Alice, first in both games among registered players.
    await standings.getByRole("button", { name: /registered only/i }).click();
    await expect(standings.getByRole("button", { name: /registered only/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(row("E2E Bob")).toHaveCount(0);
    await expect(row("E2E Alice")).toContainText("20");
  });

  test("ending the season crowns the champion on the league page and the profile", async ({
    page,
  }) => {
    const db = adminClient();
    for (const status of ["active", "completed"]) {
      const { error } = await db.from("leagues").update({ status }).eq("id", seed.publicLeagueId);
      expect(error).toBeNull();
    }

    await page.goto(`/leagues/${seed.publicLeagueId}`);
    const podium = page.getByRole("region", { name: /final standings/i });
    await expect(podium.getByText("Champion")).toBeVisible();
    await expect(podium.getByText("E2E Alice")).toBeVisible();

    await page.goto("/profile");
    await expect(page).toHaveURL(/\/auth\?/);
    await signIn(page, seed.alice);
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("link", { name: /public league/i })).toContainText(/champion/i);
  });

  test("the host starts a matchday from the manage page", async ({ page }) => {
    await page.goto(`/leagues/${seed.privateLeagueId}/manage`);
    await expect(page).toHaveURL(/\/auth\?/);
    await signIn(page, seed.owner);
    await expect(page).toHaveURL(new RegExp(`/leagues/${seed.privateLeagueId}/manage$`));

    await page.getByRole("button", { name: /^start matchday$/i }).click();
    await expect(page).toHaveURL(/\/host\/[0-9a-f-]{36}$/);

    const { data } = await adminClient()
      .from("competitions")
      .select("mode,status,visibility,metadata")
      .eq("league_id", seed.privateLeagueId);
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({ mode: "hosted", status: "lobby_open", visibility: "private" });
    expect((data![0].metadata as { source?: string }).source).toBe("matchday");
  });
});
