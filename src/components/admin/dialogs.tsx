// In-app replacements for window.confirm / window.prompt.
//
//   const { confirm, prompt, dialogs } = useAdminDialogs();
//   if (!(await confirm({ title: "Revoke access?", destructive: true }))) return;
//   const n = await prompt({ title: "Add games", inputType: "number" });
//   ...
//   return <>{dialogs}{...}</>;
//
// Both resolve when the dialog closes: confirm -> boolean, prompt -> string
// (or null when cancelled). Escape and overlay clicks count as cancel.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type ConfirmOptions = {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as a dangerous action. */
  destructive?: boolean;
};

export type PromptOptions = ConfirmOptions & {
  label: string;
  inputType?: "text" | "number" | "date";
  defaultValue?: string;
  min?: number | string;
  max?: number | string;
  placeholder?: string;
  /** Return an error message to block submission, or null when valid. */
  validate?: (value: string) => string | null;
};

type DialogState =
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void };

const confirmBtn =
  "font-display text-base uppercase italic px-5 py-2 rounded-none focus-visible:outline-2 focus-visible:outline-offset-2";

export function useAdminDialogs() {
  const [state, setState] = useState<DialogState | null>(null);
  const stateRef = useRef<DialogState | null>(null);
  stateRef.current = state;

  // Resolve any open dialog as cancelled if the owner unmounts.
  useEffect(() => {
    return () => {
      const s = stateRef.current;
      if (s?.kind === "confirm") s.resolve(false);
      if (s?.kind === "prompt") s.resolve(null);
    };
  }, []);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setState({ kind: "confirm", opts, resolve })),
    [],
  );

  const prompt = useCallback(
    (opts: PromptOptions) =>
      new Promise<string | null>((resolve) => setState({ kind: "prompt", opts, resolve })),
    [],
  );

  const close = useCallback((result: boolean | string | null) => {
    const s = stateRef.current;
    if (!s) return;
    // Clear eagerly: Radix fires onOpenChange(false) right after the action's
    // onClick, and the second call must not resolve the promise as cancelled.
    stateRef.current = null;
    if (s.kind === "confirm") s.resolve(result === true);
    else s.resolve(typeof result === "string" ? result : null);
    setState(null);
  }, []);

  const dialogs =
    state?.kind === "confirm" ? (
      <ConfirmDialog opts={state.opts} onClose={close} />
    ) : state?.kind === "prompt" ? (
      <PromptDialog opts={state.opts} onClose={close} />
    ) : null;

  return { confirm, prompt, dialogs };
}

function ConfirmDialog({
  opts,
  onClose,
}: {
  opts: ConfirmOptions;
  onClose: (result: boolean) => void;
}) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose(false)}>
      <AlertDialogContent className="rounded-none border-border bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl italic uppercase">
            {opts.title}
          </AlertDialogTitle>
          {opts.description && (
            <AlertDialogDescription className="text-sm text-foreground/70">
              {opts.description}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-none font-mono text-xs uppercase">
            {opts.cancelLabel ?? "Cancel"}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => onClose(true)}
            className={cn(
              confirmBtn,
              opts.destructive
                ? "bg-pink-shock text-background hover:bg-pink-shock/90 focus-visible:outline-pink-shock"
                : "bg-volt text-background hover:bg-volt/90 focus-visible:outline-volt",
            )}
          >
            {opts.confirmLabel ?? "Confirm"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PromptDialog({
  opts,
  onClose,
}: {
  opts: PromptOptions;
  onClose: (result: string | null) => void;
}) {
  const [value, setValue] = useState(opts.defaultValue ?? "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    const message = opts.validate?.(trimmed) ?? (trimmed ? null : "A value is required.");
    if (message) {
      setError(message);
      return;
    }
    onClose(trimmed);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose(null)}>
      <DialogContent className="rounded-none border-border bg-card">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl italic uppercase">
              {opts.title}
            </DialogTitle>
            {opts.description && (
              <DialogDescription className="text-sm text-foreground/70">
                {opts.description}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-prompt-input" className="font-mono text-[10px] uppercase">
              {opts.label}
            </Label>
            <Input
              id="admin-prompt-input"
              autoFocus
              type={opts.inputType ?? "text"}
              value={value}
              min={opts.min}
              max={opts.max}
              placeholder={opts.placeholder}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "admin-prompt-error" : undefined}
              className="rounded-none font-mono"
            />
            {error && (
              <p id="admin-prompt-error" className="font-mono text-[11px] text-pink-shock">
                {error}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => onClose(null)}
              className="border border-border px-4 py-2 font-mono text-xs uppercase hover:border-foreground/40"
            >
              {opts.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="submit"
              className={cn(
                confirmBtn,
                opts.destructive
                  ? "bg-pink-shock text-background hover:bg-pink-shock/90"
                  : "bg-volt text-background hover:bg-volt/90",
              )}
            >
              {opts.confirmLabel ?? "Save"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
