import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { ConfirmAction } from "@/components/league/confirm-action";
import { questionTypeLabel } from "@/lib/question-presentation";
import {
  acceptQuestionShare,
  declineQuestionShare,
  listQuestionInbox,
  toastShareError,
  type InboxShare,
} from "@/lib/sharing/api";
import { logActionError } from "@/lib/errors";

type Quiz = { id: string; title: string };

/**
 * Questions other hosts sent you. Renders nothing when the inbox is empty, so
 * the dashboard only changes when there is something to act on.
 */
export function QuestionInbox({ quizzes, onAccepted }: { quizzes: readonly Quiz[]; onAccepted: () => void }) {
  const [items, setItems] = useState<InboxShare[]>([]);

  const load = useCallback(async () => {
    try {
      setItems(await listQuestionInbox());
    } catch (e) {
      // The inbox is an extra; never block the dashboard on it.
      logActionError(e, "load question inbox");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="inbox-heading" className="space-y-3">
      <h2 id="inbox-heading" className="font-display text-2xl italic uppercase">
        Shared with you <span className="text-foreground/40">· {items.length}</span>
      </h2>
      <ul className="grid gap-3">
        {items.map((s) => (
          <li key={s.share_id}>
            <InboxItem
              share={s}
              quizzes={quizzes}
              onDone={(accepted) => {
                setItems((prev) => prev.filter((x) => x.share_id !== s.share_id));
                if (accepted) onAccepted();
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function InboxItem({
  share: s,
  quizzes,
  onDone,
}: {
  share: InboxShare;
  quizzes: readonly Quiz[];
  onDone: (accepted: boolean) => void;
}) {
  const navigate = useNavigate();
  const [target, setTarget] = useState<string>("new");
  const [title, setTitle] = useState(s.source_quiz_title);
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    try {
      const r = await acceptQuestionShare(
        s.share_id,
        target === "new" ? { newTitle: title } : { quizId: target },
      );
      toast.success(`Added ${r.added} question${r.added === 1 ? "" : "s"}`, {
        action: { label: "OPEN QUIZ", onClick: () => void navigate({ to: "/quizzes/$id", params: { id: r.quiz_id } }) },
      });
      onDone(true);
    } catch (e) {
      toastShareError(e, "accept question share");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    setBusy(true);
    try {
      await declineQuestionShare(s.share_id);
      onDone(false);
    } catch (e) {
      toastShareError(e, "decline question share");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full min-h-11 bg-background border border-border px-3 font-mono text-xs focus:outline-none focus:border-volt";
  const more = s.question_count - s.preview.length;

  return (
    <div className="bg-card border border-cyan-jolt/40 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <PlayerAvatar avatarId={s.sender_avatar_id} seed={s.sender_username ?? s.share_id} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <span className="font-bold">{s.sender_name}</span>
            {s.sender_username && <span className="text-foreground/50"> @{s.sender_username}</span>} sent you{" "}
            <span className="font-bold">
              {s.question_count} question{s.question_count === 1 ? "" : "s"}
            </span>
          </p>
          <p className="font-mono text-[10px] uppercase text-foreground/50 truncate">From “{s.source_quiz_title}”</p>
        </div>
      </div>

      {s.note && <p className="border-l-2 border-cyan-jolt/60 pl-3 text-sm text-foreground/80">{s.note}</p>}

      <ol className="space-y-1 text-sm text-foreground/70">
        {s.preview.map((p, i) => (
          <li key={i} className="flex gap-2">
            <span className="font-mono text-[10px] uppercase text-foreground/40 shrink-0 pt-0.5 w-20 truncate">
              {p.question_type ? questionTypeLabel(p.question_type) : "Question"}
            </span>
            <span className="truncate">{p.text || "Untitled question"}</span>
          </li>
        ))}
        {more > 0 && <li className="font-mono text-[10px] uppercase text-foreground/40">+ {more} more</li>}
      </ol>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[10px] uppercase text-foreground/60">Add to</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={field}>
            <option value="new">A new quiz</option>
            {quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
        </label>
        {target === "new" && (
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase text-foreground/60">New quiz name</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={field} />
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void accept()}
          className="min-h-11 bg-volt text-background font-display text-base uppercase italic px-5 skew-cta disabled:opacity-50"
        >
          {busy ? "Adding…" : "Add questions"}
        </button>
        <ConfirmAction
          title="Decline these questions?"
          body={`${s.sender_name} won't be notified, and the questions are removed from your inbox.`}
          confirmLabel="Decline"
          danger
          disabled={busy}
          onConfirm={() => void decline()}
          className="min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/50 hover:text-pink-shock disabled:opacity-50"
        >
          Decline
        </ConfirmAction>
      </div>
    </div>
  );
}
