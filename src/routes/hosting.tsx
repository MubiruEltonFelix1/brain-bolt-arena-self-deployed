import { createFileRoute } from "@tanstack/react-router";
import { QuizWorkspace } from "@/components/QuizWorkspace";
import { Guide } from "@/components/product/Guide";
export const Route = createFileRoute("/hosting")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { quiz?: string; panel?: string; starter?: string } => ({
    quiz: typeof s.quiz === "string" ? s.quiz : undefined,
    panel: typeof s.panel === "string" ? s.panel : undefined,
    starter: typeof s.starter === "string" ? s.starter : undefined,
  }),
  component: Hosting,
});
function Hosting() {
  const search = Route.useSearch();
  return search.panel === "guide" ? (
    <Guide />
  ) : (
    <QuizWorkspace mode="host" initialSearch={search} />
  );
}
