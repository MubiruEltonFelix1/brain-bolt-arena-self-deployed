import { createFileRoute } from "@tanstack/react-router";
import { poster, feature } from "@/lib/baraka";
import { SpotlightGame } from "@/components/SpotlightGame";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
const coverUrl = createIsomorphicFn()
  .server(() => new URL(poster, getRequestUrl()).href)
  .client(() => new URL(poster, window.location.href).href);
const description = "Earn your Joshua Baraka fan pass and challenge the group chat.";
export const Route = createFileRoute("/baraka")({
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
  component: () => <SpotlightGame />,
});
