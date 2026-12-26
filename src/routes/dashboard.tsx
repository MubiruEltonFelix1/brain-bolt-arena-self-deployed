import { createFileRoute } from "@tanstack/react-router";
import { QuizWorkspace } from "@/components/QuizWorkspace";

export const Route = createFileRoute("/dashboard")({
  component: () => <QuizWorkspace mode="library" />,
});
