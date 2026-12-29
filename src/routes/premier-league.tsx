import { createFileRoute } from "@tanstack/react-router";
import { SpotlightGame } from "@/components/SpotlightGame";
import { spotlightHead } from "@/lib/spotlight-head";

export const Route = createFileRoute("/premier-league")({
  head: () =>
    spotlightHead(
      "premier-league",
      "Premier League 2026 • Were you watching?",
      "Two seasons, one calendar year. Relive the derbies, comebacks and title race in 15 timed questions.",
    ),
  component: () => <SpotlightGame premier />,
});
