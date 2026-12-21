// BoltLoader render tests. Static markup is enough: the animation is pure CSS,
// so what matters here is the accessible structure and that every part the
// keyframes target is present.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { BoltLoader, PageLoader } from "@/components/BoltLoader";
import { LiveScreenState } from "@/components/ConnectionState";

describe("BoltLoader", () => {
  test("announces itself to screen readers by default", () => {
    const html = renderToStaticMarkup(<BoltLoader />);
    expect(html).toContain('role="status"');
    expect(html).toContain('<span class="sr-only">Loading</span>');
    expect(html).toContain('aria-hidden="true"');
  });

  test("a custom label is announced", () => {
    expect(renderToStaticMarkup(<BoltLoader label="Opening lobby" />)).toContain("Opening lobby");
  });

  test("decorative mode adds no second announcement", () => {
    const html = renderToStaticMarkup(<BoltLoader decorative />);
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain("sr-only");
  });

  test("renders the outline, the drawn stroke and three sparks", () => {
    const html = renderToStaticMarkup(<BoltLoader decorative />);
    expect(html).toContain("bolt-loader__track");
    expect(html).toContain("bolt-loader__stroke");
    expect(html.match(/bolt-loader__spark/g)?.length).toBe(3);
    expect(html).toContain('pathLength="1"');
  });

  test("keeps the bolt's proportions at any size", () => {
    const html = renderToStaticMarkup(<BoltLoader decorative size={80} />);
    expect(html).toContain('height="80"');
    expect(html).toContain('width="70"');
  });
});

describe("PageLoader", () => {
  test("shows the caption once, as visible text", () => {
    const html = renderToStaticMarkup(<PageLoader label="Loading your profile" />);
    expect(html.match(/Loading your profile/g)?.length).toBe(1);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("min-h-screen");
  });

  test("section fill sits inside a page shell instead of the viewport", () => {
    const html = renderToStaticMarkup(<PageLoader fill="section" />);
    expect(html).toContain("min-h-[60vh]");
    expect(html).not.toContain("min-h-screen");
  });
});

describe("live screens use the bolt", () => {
  test("waiting states show the bolt, not the old ring spinner", () => {
    const html = renderToStaticMarkup(<LiveScreenState title="Joining the game" />);
    expect(html).toContain("bolt-loader");
    expect(html).not.toContain("animate-spin");
    expect(html).toContain('role="status"');
  });

  test("error states stay still", () => {
    const html = renderToStaticMarkup(<LiveScreenState spinner={false} title="Game not found" />);
    expect(html).not.toContain("bolt-loader");
    expect(html).not.toContain('role="status"');
  });
});

describe("motion", () => {
  const css = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");

  test("every animated part stops under reduced motion", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain(".bolt-loader__stroke");
    expect(block).toContain("animation: none");
  });
});
