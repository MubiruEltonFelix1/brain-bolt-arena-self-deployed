import { createFileRoute } from "@tanstack/react-router";
import { feature } from "@/lib/baraka";
import { SpotlightGame } from "@/components/SpotlightGame";
import { spotlightHead } from "@/lib/spotlight-head";
const description = "Earn your Joshua Baraka fan pass and challenge the group chat.";
export const Route = createFileRoute("/baraka")({
  head: () => spotlightHead("baraka", feature.title, description),
  component: () => <SpotlightGame />,
});
