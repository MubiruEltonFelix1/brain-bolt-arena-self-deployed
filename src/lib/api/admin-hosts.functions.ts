// Mission Control — per-host statistics.
//
// Pattern mirrors src/lib/api/ai.functions.ts: authenticate with
// requireSupabaseAuth, authorize as admin with the caller's own client
// (`is_admin()` runs against their JWT), then read with the service-role
// client. Nothing is written. No email addresses are returned; the caller
// already has them from admin_list_users.

/* eslint-disable @typescript-eslint/no-explicit-any */
// Service-role reads use untyped selects (embedded counts and tables that are
// missing from the generated types), consistent with ai.functions.ts.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type AdminContext = {
  supabase: import("@supabase/supabase-js").SupabaseClient;
  userId: string;
};

const PAGE_SIZE = 1000;
const MAX_PAGES = 5;
const WEEKS = 12;
const KILL_SWITCH_CAPABILITY = "ai.kill_switch_toggled";

type SessionRow = {
  id: string;
  code: string;
  status: string;
  created_at: string;
  quiz_id: string;
  quizzes: { title: string | null } | null;
  participants: Array<{ count: number }> | null;
};

async function isAdmin(ctx: AdminContext): Promise<boolean> {
  const { data, error } = await ctx.supabase.rpc("is_admin");
  if (error) {
    console.error("[admin/hosts] is_admin check failed", error);
    return false;
  }
  return data === true;
}

/** Monday 00:00 UTC of the week containing `t`. */
function weekStart(t: number): number {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7; // 0 = Monday
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}

export const adminHostDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ profileId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const ctx = context as AdminContext;
    if (!(await isAdmin(ctx))) {
      return { ok: false as const, error: "not_authorized" as const, detail: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const profileId = data.profileId;

    // 1. Every session this user hosted, with quiz title and player count.
    const sessions: SessionRow[] = [];
    let truncated = false;
    for (let page = 0; page < MAX_PAGES; page++) {
      const from = page * PAGE_SIZE;
      const { data: rows, error } = await admin
        .from("sessions")
        .select("id, code, status, created_at, quiz_id, quizzes(title), participants(count)")
        .eq("host_id", profileId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        console.error("[admin/hosts/detail] sessions query failed", error);
        return { ok: false as const, error: "unknown" as const, detail: null };
      }
      const batch = (rows ?? []) as SessionRow[];
      sessions.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      if (page === MAX_PAGES - 1) truncated = true;
    }

    // 2. Quizzes, AI usage and authorization history run in parallel.
    const [quizzesRes, aiRes, authRes, profileRes] = await Promise.all([
      admin
        .from("quizzes")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", profileId)
        .is("archived_at", null),
      admin
        .from("ai_usage_log")
        .select("success, estimated_cost_usd")
        .eq("principal_id", profileId)
        .neq("capability", KILL_SWITCH_CAPABILITY)
        .limit(5000),
      admin
        .from("host_authorizations")
        .select("id, authorization_type, status, remaining_sessions, expires_at, created_at")
        .eq("profile_id", profileId)
        .order("created_at", { ascending: false })
        .limit(10),
      admin.from("profiles").select("display_name, created_at").eq("id", profileId).maybeSingle(),
    ]);

    for (const [label, res] of [
      ["quizzes", quizzesRes],
      ["ai_usage_log", aiRes],
      ["host_authorizations", authRes],
      ["profiles", profileRes],
    ] as const) {
      if (res.error) console.error(`[admin/hosts/detail] ${label} query failed`, res.error);
    }

    // 3. Aggregate.
    const now = Date.now();
    const since30 = now - 30 * 86_400_000;
    const players = (s: SessionRow) => Number(s.participants?.[0]?.count ?? 0);

    const totalGames = sessions.length;
    const endedGames = sessions.filter((s) => s.status === "ended").length;
    const liveGames = totalGames - endedGames;
    const playersReached = sessions.reduce((a, s) => a + players(s), 0);
    const games30d = sessions.filter((s) => new Date(s.created_at).getTime() >= since30).length;

    const quizCounts = new Map<string, { quizId: string; title: string; games: number }>();
    for (const s of sessions) {
      const q = quizCounts.get(s.quiz_id) ?? {
        quizId: s.quiz_id,
        title: s.quizzes?.title ?? "Untitled quiz",
        games: 0,
      };
      q.games += 1;
      quizCounts.set(s.quiz_id, q);
    }

    const thisWeek = weekStart(now);
    const weekly = Array.from({ length: WEEKS }, (_, i) => {
      const start = thisWeek - (WEEKS - 1 - i) * 7 * 86_400_000;
      return { weekStart: new Date(start).toISOString().slice(0, 10), games: 0, players: 0 };
    });
    const firstWeek = thisWeek - (WEEKS - 1) * 7 * 86_400_000;
    for (const s of sessions) {
      const t = new Date(s.created_at).getTime();
      if (t < firstWeek) continue;
      const idx = Math.floor((weekStart(t) - firstWeek) / (7 * 86_400_000));
      if (idx >= 0 && idx < WEEKS) {
        weekly[idx].games += 1;
        weekly[idx].players += players(s);
      }
    }

    const aiRows = (aiRes.data ?? []) as Array<{
      success: boolean;
      estimated_cost_usd: number | null;
    }>;

    return {
      ok: true as const,
      error: null,
      detail: {
        displayName:
          (profileRes.data as { display_name: string | null } | null)?.display_name ?? null,
        truncated,
        totalGames,
        games30d,
        endedGames,
        liveGames,
        completionRate: totalGames > 0 ? Math.round((endedGames / totalGames) * 1000) / 10 : null,
        playersReached,
        avgPlayersPerGame:
          totalGames > 0 ? Math.round((playersReached / totalGames) * 10) / 10 : null,
        uniqueQuizzes: quizCounts.size,
        quizzesCreated: quizzesRes.error ? null : (quizzesRes.count ?? 0),
        firstHostedAt: sessions.length ? sessions[sessions.length - 1].created_at : null,
        lastHostedAt: sessions.length ? sessions[0].created_at : null,
        topQuizzes: Array.from(quizCounts.values())
          .sort((a, b) => b.games - a.games)
          .slice(0, 5),
        weekly,
        recentGames: sessions.slice(0, 10).map((s) => ({
          id: s.id,
          code: s.code,
          status: s.status,
          createdAt: s.created_at,
          quizTitle: s.quizzes?.title ?? "Untitled quiz",
          players: players(s),
        })),
        ai: aiRes.error
          ? null
          : {
              calls: aiRows.length,
              failed: aiRows.filter((r) => !r.success).length,
              costUsd: aiRows.reduce((a, r) => a + Number(r.estimated_cost_usd || 0), 0),
            },
        authorizations: (authRes.data ?? []) as Array<{
          id: string;
          authorization_type: "single" | "bundle" | "time";
          status: string;
          remaining_sessions: number | null;
          expires_at: string | null;
          created_at: string;
        }>,
      },
    };
  });

export type HostDetail = NonNullable<Awaited<ReturnType<typeof adminHostDetail>>["detail"]>;
