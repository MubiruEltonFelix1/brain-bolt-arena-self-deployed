import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * A button that asks before doing something hard to undo. The body is one
 * line that says what will happen.
 */
export function ConfirmAction({
  children,
  title,
  body,
  confirmLabel,
  onConfirm,
  danger = false,
  disabled = false,
  className,
}: {
  children: ReactNode;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  danger?: boolean;
  disabled?: boolean;
  className: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" disabled={disabled} className={className}>
          {children}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-none sm:rounded-none border-2 border-border bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl italic uppercase font-normal">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-foreground/70">
            {body}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className="min-h-11 rounded-none border-border bg-transparent font-mono text-xs uppercase hover:bg-border hover:text-foreground">
            Keep it
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={`min-h-11 rounded-none font-mono text-xs uppercase ${
              danger
                ? "bg-pink-shock text-background hover:bg-pink-shock/90"
                : "bg-volt text-background hover:bg-volt/90"
            }`}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
