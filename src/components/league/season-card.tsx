import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { toastError } from "@/lib/errors";
import { ConfirmAction } from "@/components/league/confirm-action";
import { LEAGUE_STAGE_LABEL, type LeagueStatus } from "@/lib/leagues/season";

const STEPS: LeagueStatus[] = ["draft", "registration_open", "active", "completed"];

const HELP: Record<LeagueStatus, string> = {
  draft: "Players can't register yet. Open registration when you're ready to share the league.",
  registration_open: "Players can register. Start the season to run matchdays.",
  active: "Players can still register, and you can run matchdays.",
  completed: "Standings are final. Start a new league for the next season.",
};

/** The season lifecycle, with one primary next step. */
export function SeasonCard({
  league,
  effective,
  onChanged,
}: {
  league: { id: string; status: LeagueStatus; archived_at: string | null };
  effective: LeagueStatus;
  onChanged: () => void;
}) {
  async function moveTo(next: LeagueStatus, message: string) {
    const { error } = await supabase
      .from("leagues")
      .update({ status: next } as never)
      .eq("id", league.id);
    if (error) return toastError(error, { context: "change season stage" });
    toast.success(message);
    onChanged();
  }

  const current = STEPS.indexOf(effective);
  const primary =
    "min-h-12 bg-volt text-background font-display text-lg uppercase italic px-6 skew-cta active:scale-95 disabled:opacity-50";
  const quiet = "min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/60 hover:text-volt";

  return (
    <section
      aria-labelledby="season-heading"
      className="bg-card border border-border p-5 space-y-4"
    >
      <h2 id="season-heading" className="font-display text-2xl italic uppercase">
        Season
      </h2>

      <ol className="grid grid-cols-4 gap-1" aria-label="Season stages">
        {STEPS.map((step, i) => (
          <li
            key={step}
            aria-current={i === current ? "step" : undefined}
            className={`border-t-4 pt-2 font-mono text-[9px] sm:text-[10px] uppercase leading-tight ${
              i < current
                ? "border-volt/40 text-foreground/50"
                : i === current
                  ? "border-volt text-volt"
                  : "border-border text-foreground/40"
            }`}
          >
            {LEAGUE_STAGE_LABEL[step]}
          </li>
        ))}
      </ol>

      <p className="text-sm text-foreground/70">
        {league.archived_at
          ? "This league is archived. Restore it in Settings to make changes."
          : HELP[effective]}
      </p>

      {!league.archived_at && (
        <div className="flex flex-wrap items-center gap-3">
          {league.status === "draft" && (
            <>
              <button
                type="button"
                className={primary}
                onClick={() => void moveTo("registration_open", "Registration is open")}
              >
                Open registration
              </button>
              <button
                type="button"
                className={quiet}
                onClick={() => void moveTo("active", "The season has started")}
              >
                Start season now
              </button>
            </>
          )}
          {league.status === "registration_open" && (
            <>
              <button
                type="button"
                className={primary}
                onClick={() => void moveTo("active", "The season has started")}
              >
                Start season
              </button>
              <button
                type="button"
                className={quiet}
                onClick={() => void moveTo("draft", "Moved back to draft")}
              >
                Back to draft
              </button>
            </>
          )}
          {league.status === "active" && (
            <ConfirmAction
              title="End the season?"
              body="Standings become final, registration closes and no more matchdays can be started. This can't be undone."
              confirmLabel="End season"
              onConfirm={() =>
                void moveTo("completed", "Season complete. The champion is crowned.")
              }
              className={quiet}
            >
              End season
            </ConfirmAction>
          )}
        </div>
      )}
    </section>
  );
}
