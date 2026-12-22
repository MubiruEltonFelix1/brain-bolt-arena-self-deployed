import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import {
  MAX_SHARE_NOTE,
  findShareRecipient,
  sendQuestionShare,
  toastShareError,
  type ShareRecipient,
} from "@/lib/sharing/api";

/** Find a host by username, add an optional note, send. */
export function SendQuestionsDialog({
  open,
  onOpenChange,
  quizId,
  questionIds,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quizId: string;
  questionIds: string[];
  onSent: () => void;
}) {
  const [username, setUsername] = useState("");
  const [recipient, setRecipient] = useState<ShareRecipient | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername("");
    setRecipient(null);
    setNotFound(false);
    setNote("");
  }, [open]);

  async function find(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    setNotFound(false);
    try {
      const r = await findShareRecipient(username);
      setRecipient(r);
      setNotFound(!r);
    } catch (err) {
      toastShareError(err, "find share recipient");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!recipient) return;
    setBusy(true);
    try {
      const r = await sendQuestionShare({ username: recipient.username, quizId, questionIds, note });
      toast.success(`Sent ${r.question_count} question${r.question_count === 1 ? "" : "s"} to ${r.recipient_name}`);
      onSent();
      onOpenChange(false);
    } catch (err) {
      toastShareError(err, "send questions");
    } finally {
      setBusy(false);
    }
  }

  const count = questionIds.length;
  const field =
    "w-full min-h-11 bg-background border border-border px-3 font-mono text-sm focus:outline-none focus:border-volt";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-none sm:rounded-none border-2 border-border bg-card">
        <DialogTitle className="font-display text-2xl italic uppercase font-normal">
          Send {count} question{count === 1 ? "" : "s"}
        </DialogTitle>
        <DialogDescription className="text-sm text-foreground/70">
          The host gets a copy in their inbox. Your quiz doesn't change.
        </DialogDescription>

        <form onSubmit={find} className="space-y-2">
          <label htmlFor="share-username" className="font-mono text-[10px] uppercase text-foreground/60">
            Host's username
          </label>
          <div className="flex gap-2">
            <input
              id="share-username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setRecipient(null);
                setNotFound(false);
              }}
              placeholder="@username"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              className={field}
            />
            <button
              type="submit"
              disabled={busy || !username.trim()}
              className="min-h-11 border border-border px-4 font-mono text-xs uppercase hover:border-volt hover:text-volt disabled:opacity-40"
            >
              Find
            </button>
          </div>
          {notFound && (
            <p role="alert" className="text-sm text-pink-shock">
              No host has that username. Check the spelling with them.
            </p>
          )}
        </form>

        {recipient && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 border border-volt/40 bg-volt/5 p-3">
              <PlayerAvatar avatarId={recipient.avatar_id} seed={recipient.profile_id} size={36} />
              <div className="min-w-0">
                <p className="font-bold truncate">{recipient.display_name}</p>
                <p className="font-mono text-[10px] uppercase text-foreground/50">@{recipient.username}</p>
              </div>
            </div>
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-foreground/60">Note (optional)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, MAX_SHARE_NOTE))}
                rows={2}
                placeholder="For Friday's quiz night"
                className="w-full bg-background border border-border px-3 py-2 text-sm focus:outline-none focus:border-volt"
              />
            </label>
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy}
              className="w-full min-h-12 bg-volt text-background font-display text-lg uppercase italic skew-cta disabled:opacity-50"
            >
              {busy ? "Sending…" : `Send to ${recipient.display_name}`}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
