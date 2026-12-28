import { createFileRoute } from "@tanstack/react-router";
import { SpotlightGame } from "@/components/SpotlightGame";
import { spotlightHead } from "@/lib/spotlight-head";
const feature = { title: "2026 Rewind • Were You Even Online?" };
const description =
  "Race the clock through African music, sport, film and tech. Can your group chat beat your score?";
export const Route = createFileRoute("/rewind")({
  head: () => spotlightHead("rewind", feature.title, description),
  component: () => <SpotlightGame rewind />,
});
