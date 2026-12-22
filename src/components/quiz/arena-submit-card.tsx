import { useEffect, useState } from "react";
import { toast } from "sonner";
import { fetchArenaPublicationState, type ArenaPublicationState } from "@/lib/arena";
import { setArenaCategory, setArenaPublicationStatus } from "@/lib/api/arena-creator.functions";
import { logActionError, toastError } from "@/lib/errors";

export const ARENA_CATEGORIES = ["Entertainment", "Sports", "Politics", "Trivia", "Mixed", "Science", "History", "Geography"];

const STATUS_COPY: Record<string, { label: string; body: string; tone: string }> = {
  draft: { label: "Not in Arena", body: "Apply to let anyone play this quiz on their own in the Arena.", tone: "text-foreground/60" },
  pending_review: { label: "In review", body: "An admin is checking your quiz. It goes live in the Arena once approved.", tone: "text-amber-spark" },
  published: { label: "Live in Arena", body: "Anyone can play this quiz solo in the Arena.", tone: "text-volt" },
  hidden: { label: "Hidden", body: "Your quiz is out of the Arena. Apply again to bring it back.", tone: "text-foreground/60" },
  archived: { label: "Removed by admin", body: "An admin removed this quiz from the Arena.", tone: "text-pink-shock" },
};

/** Apply to put a quiz in the Arena; an admin approves it. */
export function ArenaSubmitCard({ quizId }: { quizId: string }) {
  const [state, setState] = useState<ArenaPublicationState | null>(null);
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const s = await fetchArenaPublicationState(quizId);
      setState(s);
      setCategory(s?.arena_category ?? "");
    } catch (e) {
      logActionError(e, "load arena publication state");
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  async function apply() {
    setBusy(true);
    try {
      if (category && category !== state?.arena_category) {
        const c = await setArenaCategory({ data: { p_quiz_id: quizId, p_category: category } });
        if (!c.ok) throw new Error(c.error);
      }
      const r = await setArenaPublicationStatus({ data: { p_quiz_id: quizId, p_status: "published" } });
      if (!r.ok) {
        if (r.error === "not_eligible") toast.error("Fix the items listed below, then apply again.");
        else toastError(new Error(r.error), { context: "apply to arena" });
      } else {
        toast.success("Sent for review", { description: "You'll see it here as soon as an admin approves it." });
      }
      await load();
    } catch (e) {
      toastError(e, { context: "apply to arena" });
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    try {
      const r = await setArenaPublicationStatus({ data: { p_quiz_id: quizId, p_status: "hidden" } });
      if (!r.ok) toastError(new Error(r.error), { context: "withdraw from arena" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!state || state.error) return null;
  const status = STATUS_COPY[state.current_status] ?? STATUS_COPY.draft;
  const canApply = state.current_status === "draft" || state.current_status === "hidden";
  const canWithdraw = state.current_status === "pending_review" || state.current_status === "published";

  return (
    <section aria-labelledby="arena-card" className="border border-border bg-card p-5 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="arena-card" className="font-display text-2xl italic uppercase">Arena</h2>
        <span className={`font-mono text-[10px] uppercase tracking-widest ${status.tone}`}>{status.label}</span>
      </div>
      <p className="text-sm text-foreground/70">{status.body}</p>

      {canApply && state.errors.length > 0 && (
        <ul className="space-y-1 border-l-2 border-pink-shock/60 pl-3 text-sm text-foreground/80">
          {state.errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
      )}

      {canApply && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1">
            <span className="font-mono text-[10px] uppercase text-foreground/60">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 bg-background border border-border px-3 font-mono text-xs uppercase focus:outline-none focus:border-volt"
            >
              <option value="">Pick a category…</option>
              {ARENA_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy || !category}
            onClick={() => void apply()}
            className="min-h-11 bg-volt text-background font-display text-base uppercase italic px-5 skew-cta disabled:opacity-40"
          >
            {busy ? "Sending…" : "Apply to Arena"}
          </button>
        </div>
      )}

      {canWithdraw && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void withdraw()}
          className="min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/50 hover:text-pink-shock disabled:opacity-50"
        >
          {state.current_status === "published" ? "Take out of Arena" : "Withdraw application"}
        </button>
      )}
    </section>
  );
}
