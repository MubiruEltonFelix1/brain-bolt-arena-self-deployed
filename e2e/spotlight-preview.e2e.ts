import { expect, test } from "@playwright/test";

test.use({ userAgent: "WhatsApp/2.24.10.15 A" });

for (const slug of ["baraka", "rewind", "premier-league"]) {
  test(slug + " exposes a lightweight link preview without JavaScript", async ({ request }) => {
    const page = await request.get("/" + slug);
    expect(page.ok()).toBeTruthy();
    const head = (await page.text()).split("</head>")[0];
    const tags = [...head.matchAll(/<meta property="og:image" content="([^"]+)"/g)];
    expect(tags).toHaveLength(1);
    const url = new URL(tags[0][1]);
    expect(url.origin).toBe(new URL(page.url()).origin);
    expect(url.pathname).toMatch(new RegExp("^/share/" + slug + "-v[0-9]+\\.jpg$"));
    const image = await request.get(url.href);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toContain("image/jpeg");
    const bytes = await image.body();
    expect(bytes.readUInt16BE(0)).toBe(0xffd8);
    expect(bytes.length).toBeLessThan(256 * 1024);
  });
}
