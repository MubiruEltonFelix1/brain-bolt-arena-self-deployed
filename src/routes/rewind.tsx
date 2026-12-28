import { createFileRoute } from "@tanstack/react-router";
const poster = "/rewind.webp",
  feature = { title: "2026 Rewind • Were You Even Online?" };
import { SpotlightGame } from "@/components/SpotlightGame";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
const coverUrl = createIsomorphicFn()
  .server(() => new URL(poster, getRequestUrl()).href)
  .client(() => new URL(poster, window.location.href).href);
const description =
  "Race the clock through African music, sport, film and tech. Can your group chat beat your score?";
export const Route = createFileRoute("/rewind")({
  head: () => ({
    meta: [
      { title: feature.title + " | BrainBolt" },
      { property: "og:title", content: feature.title },
      { property: "og:image", content: coverUrl() },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: description },
      { property: "og:description", content: description },
      { name: "twitter:description", content: description },
      { name: "twitter:title", content: feature.title },
      { name: "twitter:image", content: coverUrl() },
    ],
  }),
  component: () => <SpotlightGame rewind />,
});
