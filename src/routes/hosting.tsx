import { createFileRoute } from "@tanstack/react-router";
import { QuizWorkspace } from "@/components/QuizWorkspace";

export const Route = createFileRoute("/hosting")({
  component: () => <QuizWorkspace mode="host" />,
});
