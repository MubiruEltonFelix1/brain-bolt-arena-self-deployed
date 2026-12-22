import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { shareErrorMessage } from "@/lib/sharing/api";

describe("shareErrorMessage", () => {
  test("maps the server's share reasons to plain copy", () => {
    expect(shareErrorMessage({ message: "share.recipient_not_found" })).toContain("No host");
    expect(shareErrorMessage({ message: "ERROR: share.rate_limited" })).toContain("tomorrow");
  });

  test("leaves other errors to the shared classifier", () => {
    expect(shareErrorMessage({ message: "Failed to fetch" })).toBeNull();
    expect(shareErrorMessage(null)).toBeNull();
  });

  test("every reason the migration raises has copy", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261222090000_question_shares.sql"), "utf8");
    const raised = new Set([...sql.matchAll(/RAISE EXCEPTION '(share\.[a-z_]+)'/g)].map((m) => m[1]));
    expect(raised.size).toBeGreaterThan(5);
    for (const reason of raised) expect(shareErrorMessage({ message: reason })).not.toBeNull();
  });
});
