import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";

const pageOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

// Link crawlers read the initial HTML. Keep these small JPEGs independent of gameplay art.
export function spotlightHead(
  slug: "baraka" | "rewind" | "premier-league",
  title: string,
  description: string,
) {
  const origin = pageOrigin();
  const image = new URL("/share/" + slug + (slug === "rewind" ? "-v2.jpg" : "-v1.jpg"), origin)
    .href;
  return {
    meta: [
      { title: title + " | BrainBolt" },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: new URL("/" + slug, origin).href },
      { property: "og:site_name", content: "BrainBolt" },
      { property: "og:image", content: image },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "720" },
      { property: "og:image:height", content: "720" },
      { property: "og:image:alt", content: title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:description", content: description },
      { name: "twitter:title", content: title },
      { name: "twitter:image", content: image },
    ],
  };
}
