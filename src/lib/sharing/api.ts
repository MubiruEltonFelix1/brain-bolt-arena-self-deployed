// Host collaboration: send ticked questions to another host by username.
// Typed wrappers over the question-share RPCs (20261222090000), plus the
// plain copy for their stable `share.<reason>` errors.

import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logActionError, toastError } from "@/lib/errors";

export type ShareRecipient = {
  profile_id: string;
  username: string;
  display_name: string;
  avatar_id: string | null;
};

export type InboxShare = {
  share_id: string;
  sender_name: string;
  sender_username: string | null;
  sender_avatar_id: string | null;
  source_quiz_title: string;
  note: string | null;
  question_count: number;
  preview: Array<{ text: string | null; question_type: string | null }>;
  created_at: string;
};

export const MAX_SHARE_QUESTIONS = 200;
export const MAX_SHARE_NOTE = 280;

type RpcResult = { data: unknown; error: unknown };
async function rows<T>(fn: string, args?: Record<string, unknown>): Promise<T[]> {
  const { data, error } = (await (supabase as unknown as {
    rpc: (f: string, a?: Record<string, unknown>) => PromiseLike<RpcResult>;
  }).rpc(fn, args)) as RpcResult;
  if (error) throw error;
  return (Array.isArray(data) ? data : data == null ? [] : [data]) as T[];
}

export async function findShareRecipient(username: string): Promise<ShareRecipient | null> {
  return (await rows<ShareRecipient>("find_share_recipient", { p_username: username }))[0] ?? null;
}

export async function sendQuestionShare(args: {
  username: string;
  quizId: string;
  questionIds: string[];
  note?: string;
}): Promise<{ share_id: string; recipient_name: string; question_count: number }> {
  const row = (
    await rows<{ share_id: string; recipient_name: string; question_count: number }>("send_question_share", {
      p_username: args.username,
      p_quiz_id: args.quizId,
      p_question_ids: args.questionIds,
      p_note: args.note?.trim() || null,
    })
  )[0];
  if (!row) throw new Error("share.unavailable");
  return row;
}

export const listQuestionInbox = () => rows<InboxShare>("list_question_inbox");

export async function acceptQuestionShare(
  shareId: string,
  target: { quizId: string } | { newTitle: string },
): Promise<{ quiz_id: string; added: number }> {
  const row = (
    await rows<{ quiz_id: string; added: number }>("accept_question_share", {
      p_share_id: shareId,
      p_target_quiz_id: "quizId" in target ? target.quizId : null,
      p_new_quiz_title: "newTitle" in target ? target.newTitle : null,
    })
  )[0];
  if (!row) throw new Error("share.unavailable");
  return row;
}

export async function declineQuestionShare(shareId: string): Promise<void> {
  await rows("decline_question_share", { p_share_id: shareId });
}

const COPY: Record<string, string> = {
  "share.sign_in_required": "Sign in to continue.",
  "share.not_host": "Only hosts can send and receive questions.",
  "share.not_owner": "You can only send questions from your own quizzes.",
  "share.recipient_not_found": "No host has that username. Check the spelling with them.",
  "share.questions_invalid": "Tick at least one question to send.",
  "share.too_many": `You can send up to ${MAX_SHARE_QUESTIONS} questions at a time.`,
  "share.note_too_long": `Keep the note under ${MAX_SHARE_NOTE} characters.`,
  "share.rate_limited": "You've sent a lot today. Try again tomorrow.",
  "share.not_found": "That share is no longer available.",
  "share.already_handled": "You've already responded to this share.",
  "share.target_invalid": "Pick one of your own quizzes.",
  "share.unavailable": "That didn't go through. Try again.",
};

export function shareErrorMessage(error: unknown): string | null {
  const message =
    error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "";
  const key = message.match(/share\.[a-z_]+/)?.[0];
  return key ? (COPY[key] ?? null) : null;
}

export function toastShareError(error: unknown, context: string): void {
  const friendly = shareErrorMessage(error);
  if (friendly) {
    logActionError(error, context);
    toast.error(friendly);
    return;
  }
  toastError(error, { context });
}
