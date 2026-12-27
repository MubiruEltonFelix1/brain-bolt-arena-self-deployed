// Run after npm run build and node prototypes/spark/build-demo.cjs.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1050, height: 800 },
  });
  const path = fileURLToPath(new URL("../../prototypes/spark/Bolt-Lobby.html", import.meta.url));
  await context.route("**/*", route => route.request().isNavigationRequest()
    ? route.fulfill({ path, contentType: "text/html" }) : route.abort());
  const errors = [];
  const player = await context.newPage();
  const host = await context.newPage();
  for (const page of [player, host]) page.on("pageerror", error => errors.push(error.message));
  await player.setViewportSize({ width: 320, height: 700 });
  await player.goto("http://localhost:9876/#player");
  await player.waitForSelector("#lobby-players-heading");
  await host.goto("http://localhost:9876/#host");
  await host.getByRole("button", { name: "250", exact: true }).click();
  for (const page of [player, host]) {
    await page.locator("#lobby-players-heading").filter({ hasText: "250" }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await host.waitForSelector(".crew-wall canvas[data-ready]");
  const group = await host.getByText(/Group 1 \/ \d+/).innerText();
  const groups = Number(group.split("/").pop());
  let seats = 0;
  for (let i = 1; i <= groups; i++) {
    await host.getByText("Group " + i + " / " + groups, { exact: true }).waitFor();
    seats += await host.locator("[data-look]").count();
    if (i < groups) await host.getByRole("button", { name: "Next group" }).click();
  }
  assert.equal(seats, 250);
  await host.getByText(/Preview countdown/).click();
  await host.waitForSelector(".bolt-launch");
  await host.waitForSelector(".bolt-podium canvas[data-ready]");
  const ranks = host.locator(".victory-step strong");
  assert.deepEqual(await ranks.allTextContents(), ["#2", "#1", "#3"]);
  await host.getByText("Player view").click();
  await host.setViewportSize({ width: 360, height: 740 });
  await host.waitForSelector(".victory-step small");
  await host.getByText("Tie for first").click();
  await ranks.first().filter({ hasText: "#1" }).waitFor();
  assert.deepEqual(await ranks.allTextContents(), ["#1", "#1", "#3"]);
  await host.getByText(/Replay countdown/i).click();
  await host.waitForSelector(".bolt-launch");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
