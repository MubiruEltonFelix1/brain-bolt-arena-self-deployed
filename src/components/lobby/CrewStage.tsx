import "./CrewStage.css";
import { recordIssue } from "@/lib/runtime-health";
import { useEffect, useRef } from "react";

export function CrewStage() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let gone = false,
      dispose: (() => void) | undefined;
    const fallback = () => {
      if (gone) return;
      recordIssue("graphics");
      delete canvas.dataset.ready;
      canvas.hidden = true;
    };
    import("../../../prototypes/spark/stage.js")
      .then(({ mountStage }) => {
        if (!gone) dispose = mountStage(canvas, fallback);
      })
      .catch(fallback);
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="absolute inset-0 size-full pointer-events-none"
    />
  );
}
