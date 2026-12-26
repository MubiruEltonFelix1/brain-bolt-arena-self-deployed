// Server functions for the AI Question Builder.
//
// First real *.functions.ts in src/lib/api/ — the existing example.functions.ts
// is a "hello world" demo with no middleware. Pattern is:
//   createServerFn({ method: "POST" })
//     .middleware([requireSupabaseAuth])
//     .inputValidator(z.object(...))
//     .handler(async ({ data, context }) => { ... })
//
// The handler NEVER throws raw provider errors — it returns the typed
// GenerationResult / RegenerationResult envelope from BrainBoltAiService.
// The client renders friendly messages via FRIENDLY_MESSAGES[error.code].

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BrainBoltAiService, MAX_GENERATION_COUNT } from "@/lib/ai/service.server";
import {
  SUPPORTED_AI_TYPES,
  type GenerateQuestionsRequest,
  type RegenerateQuestionRequest,
} from "@/lib/ai/types";
import { questionSchema } from "@/lib/quiz/validate";

const SUPPORTED_TYPE_ENUM = z.enum(SUPPORTED_AI_TYPES);

const generateQuestionsInput = z.object({
  quizId: z.string().uuid(),
  topic: z.string().trim().min(1).max(200),
  count: z.number().int().min(1).max(MAX_GENERATION_COUNT),
  difficulty: z.enum(["easy", "medium", "hard"]),
  types: z.array(SUPPORTED_TYPE_ENUM).min(1).max(SUPPORTED_AI_TYPES.length),
  instructions: z.string().trim().max(500).optional(),
  excludeExistingTopicDuplication: z.boolean().optional(),
});

const regenerateQuestionInput = z.object({
  quizId: z.string().uuid(),
  replace: questionSchema,
  instructions: z.string().trim().max(500).optional(),
});

/**
 * Generate a draft batch of questions for the given quiz.
 *
 * Authorization: server-side `can('ai.generate_questions', quizId)` via
 * the Supabase RPC. Returns the typed GenerationResult envelope; the
 * `not_authorized` error code is set when the principal is not the quiz
 * owner + host-capable.
 */
export const generateQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateQuestionsInput)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as {
      supabase: import("@supabase/supabase-js").SupabaseClient;
      userId: string;
    };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 1. Authorize via the existing can(...) resolver.
    const { data: allowed, error: canErr } = await supabase.rpc("can", {
      p_action: "ai.generate_questions",
      p_resource: data.quizId,
    });
    if (canErr) {
      console.error("[ai/generateQuestions] can() RPC failed", canErr);
      return { draft: null, warnings: [], error: "unknown" as const };
    }
    if (allowed !== true) {
      // Authorization denied — log a failed usage row then return the
      // typed envelope. No AI call was made (no provider cost).
      await recordAuthDenied(supabaseAdmin, userId, "ai.generate_questions");
      return { draft: null, warnings: [], error: "not_authorized" as const };
    }

    // 2. Fetch existing question texts (max 20) for de-duplication context.
    // The caller can opt out via excludeExistingTopicDuplication: false.
    // Default (true) sends the existing texts to the LLM so it can avoid
    // duplicates. Opt-out skips the fetch AND sends an empty list.
    let existingQuestionTexts: string[] | undefined;
    if (data.excludeExistingTopicDuplication !== false) {
      const { data: existing, error: qsErr } = await supabase
        .from("questions")
        .select("text")
        .eq("quiz_id", data.quizId)
        .order("position", { ascending: true })
        .limit(20);
      if (!qsErr && existing && existing.length > 0) {
        existingQuestionTexts = (existing as { text: string }[]).map((q) => q.text);
      }
    }

    // 3. Run the AI service.
    const svc = new BrainBoltAiService();
    const req: GenerateQuestionsRequest = {
      quizId: data.quizId,
      topic: data.topic,
      count: data.count,
      difficulty: data.difficulty,
      types: data.types,
      instructions: data.instructions,
      existingQuestionTexts,
    };
    return await svc.generateQuestions(supabaseAdmin, userId, req);
  });

/**
 * Regenerate one previously-generated question. Same authorization model.
 */
export const regenerateQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(regenerateQuestionInput)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as {
      supabase: import("@supabase/supabase-js").SupabaseClient;
      userId: string;
    };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: allowed, error: canErr } = await supabase.rpc("can", {
      p_action: "ai.generate_questions",
      p_resource: data.quizId,
    });
    if (canErr) {
      console.error("[ai/regenerateQuestion] can() RPC failed", canErr);
      return { question: null, warnings: [], error: "unknown" as const };
    }
    if (allowed !== true) {
      await recordAuthDenied(supabaseAdmin, userId, "ai.regenerate_question");
      return { question: null, warnings: [], error: "not_authorized" as const };
    }

    const svc = new BrainBoltAiService();
    const req: RegenerateQuestionRequest = {
      quizId: data.quizId,
      replace: data.replace,
      instructions: data.instructions,
    };
    return await svc.regenerateQuestion(supabaseAdmin, userId, req);
  });

/**
 * Record a denied-auth attempt to ai_usage_log. Mirrors the UsageRecord
 * shape; the entry proves the user tried (and was blocked) so we can audit
 * attempted spend.
 */
async function recordAuthDenied(
  supabaseAdmin: import("@supabase/supabase-js").SupabaseClient,
  principalId: string,
  capability: "ai.generate_questions" | "ai.regenerate_question",
): Promise<void> {
  const { error } = await supabaseAdmin.from("ai_usage_log").insert({
    principal_id: principalId,
    capability,
    model: process.env.BRAINBOLT_AI_MODEL ?? "us.deepseek.r1-v1:0",
    prompt_version:
      capability === "ai.generate_questions" ? "generate_questions_v1" : "regenerate_question_v1",
    input_tokens: 0,
    output_tokens: 0,
    latency_ms: 0,
    estimated_cost_usd: 0,
    success: false,
    error_kind: "not_authorized",
  });
  if (error) {
    console.error("[ai] failed to record auth-denied row", error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Admin-only server functions (Mission Control)                      */
/* ------------------------------------------------------------------ */

type AdminContext = {
  supabase: import("@supabase/supabase-js").SupabaseClient;
  userId: string;
};

async function requireAdmin(context: AdminContext): Promise<boolean> {
  const { data: allowed, error } = await context.supabase.rpc("can", {
    p_action: "admin.ai.stats",
    p_resource: null,
  });
  if (error) {
    console.error("[admin] Permission check failed", error.code);
    throw new Error("Admin access could not be checked. Try again.");
  }
  return allowed === true;
}

/**
 * Kill switch toggles are stored as audit rows in ai_usage_log with this
 * capability; `estimated_cost_usd = 1` encodes "on" (read by
 * BrainBoltAiService.isKillSwitchEnabled). They are not AI usage, so every
 * usage statistic below excludes them — otherwise each "on" toggle would add
 * $1 to reported spend.
 */
const KILL_SWITCH_CAPABILITY = "ai.kill_switch_toggled";

/** PostgREST returns at most 1000 rows per request; page through the log. */
const USAGE_PAGE_SIZE = 1000;
const USAGE_MAX_PAGES = 50;
/** The daily chart never spans more than this many days. */
const DAILY_MAX_DAYS = 90;

type UsageRow = {
  capability: string;
  success: boolean;
  estimated_cost_usd: number | string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  error_kind: string | null;
  model: string;
  created_at: string;
  principal_id: string;
};

/** ai_usage_log is missing from the generated Supabase types; one untyped escape hatch. */
function usageLog(client: import("@supabase/supabase-js").SupabaseClient) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client.from("ai_usage_log" as never) as any;
}

async function fetchUsageRows(
  supabaseAdmin: import("@supabase/supabase-js").SupabaseClient,
  sinceIso: string | null,
): Promise<{ rows: UsageRow[]; truncated: boolean; error: unknown }> {
  const rows: UsageRow[] = [];
  for (let page = 0; page < USAGE_MAX_PAGES; page++) {
    const from = page * USAGE_PAGE_SIZE;
    let query = usageLog(supabaseAdmin)
      .select(
        "capability, success, estimated_cost_usd, input_tokens, output_tokens, latency_ms, error_kind, model, created_at, principal_id",
      )
      .neq("capability", KILL_SWITCH_CAPABILITY)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + USAGE_PAGE_SIZE - 1);
    if (sinceIso) query = query.gte("created_at", sinceIso);
    const { data, error } = await query;
    if (error) return { rows, truncated: false, error };
    const batch = (data ?? []) as UsageRow[];
    rows.push(...batch);
    if (batch.length < USAGE_PAGE_SIZE) return { rows, truncated: false, error: null };
  }
  return { rows, truncated: true, error: null };
}

async function displayNamesFor(
  supabaseAdmin: import("@supabase/supabase-js").SupabaseClient,
  userIds: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return names;
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, display_name")
    .in("id", ids);
  if (error) {
    console.error("[admin/ai] profile lookup failed", error);
    return names;
  }
  for (const p of (data ?? []) as Array<{ id: string; display_name: string | null }>) {
    if (p.display_name) names.set(p.id, p.display_name);
  }
  return names;
}

function utcDay(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

export const adminAiStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      /** Look-back window in days; null means all time. */
      days: z.number().int().min(1).max(365).nullable().default(30),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as AdminContext;
    if (!(await requireAdmin(ctx))) {
      return { error: "not_authorized" as const, stats: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const now = Date.now();
    const sinceIso =
      data.days != null ? new Date(now - data.days * 86_400_000).toISOString() : null;
    const { rows: logs, truncated, error } = await fetchUsageRows(supabaseAdmin, sinceIso);

    if (error) {
      console.error("[admin/ai/stats] failed", error);
      return { error: "unknown" as const, stats: null };
    }

    const cost = (r: UsageRow) => Number(r.estimated_cost_usd || 0);
    const totalCalls = logs.length;
    const successCalls = logs.filter((r) => r.success).length;
    const timed = logs.filter((r) => (r.latency_ms ?? 0) > 0);

    type CapAgg = {
      capability: string;
      calls: number;
      success: number;
      failed: number;
      costUsd: number;
      inputTokens: number;
      outputTokens: number;
      latencySum: number;
      latencyCount: number;
    };
    const caps = new Map<string, CapAgg>();
    const models = new Map<
      string,
      {
        model: string;
        calls: number;
        success: number;
        costUsd: number;
        inputTokens: number;
        outputTokens: number;
      }
    >();
    const errors = new Map<string, number>();
    const users = new Map<
      string,
      { principalId: string; calls: number; failed: number; costUsd: number }
    >();

    for (const r of logs) {
      const c = caps.get(r.capability) ?? {
        capability: r.capability,
        calls: 0,
        success: 0,
        failed: 0,
        costUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
        latencySum: 0,
        latencyCount: 0,
      };
      c.calls += 1;
      if (r.success) c.success += 1;
      else c.failed += 1;
      c.costUsd += cost(r);
      c.inputTokens += r.input_tokens ?? 0;
      c.outputTokens += r.output_tokens ?? 0;
      if ((r.latency_ms ?? 0) > 0) {
        c.latencySum += r.latency_ms ?? 0;
        c.latencyCount += 1;
      }
      caps.set(r.capability, c);

      const m = models.get(r.model) ?? {
        model: r.model,
        calls: 0,
        success: 0,
        costUsd: 0,
        inputTokens: 0,
        outputTokens: 0,
      };
      m.calls += 1;
      if (r.success) m.success += 1;
      m.costUsd += cost(r);
      m.inputTokens += r.input_tokens ?? 0;
      m.outputTokens += r.output_tokens ?? 0;
      models.set(r.model, m);

      if (!r.success) {
        const kind = r.error_kind ?? "unknown";
        errors.set(kind, (errors.get(kind) ?? 0) + 1);
      }

      const u = users.get(r.principal_id) ?? {
        principalId: r.principal_id,
        calls: 0,
        failed: 0,
        costUsd: 0,
      };
      u.calls += 1;
      if (!r.success) u.failed += 1;
      u.costUsd += cost(r);
      users.set(r.principal_id, u);
    }

    // Contiguous daily buckets (UTC) so the chart has no gaps.
    const dailyDays = Math.min(data.days ?? DAILY_MAX_DAYS, DAILY_MAX_DAYS);
    const daily = new Map<
      string,
      { day: string; calls: number; success: number; failed: number; costUsd: number }
    >();
    for (let i = dailyDays - 1; i >= 0; i--) {
      const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
      daily.set(day, { day, calls: 0, success: 0, failed: 0, costUsd: 0 });
    }
    for (const r of logs) {
      const bucket = daily.get(utcDay(r.created_at));
      if (!bucket) continue;
      bucket.calls += 1;
      if (r.success) bucket.success += 1;
      else bucket.failed += 1;
      bucket.costUsd += cost(r);
    }

    // Principal ids equal auth user ids for user principals.
    const topUsersRaw = Array.from(users.values())
      .sort((a, b) => b.calls - a.calls || b.costUsd - a.costUsd)
      .slice(0, 10);
    const names = await displayNamesFor(
      supabaseAdmin,
      topUsersRaw.map((u) => u.principalId),
    );

    return {
      error: null,
      stats: {
        days: data.days,
        truncated,
        totalCalls,
        successCalls,
        failedCalls: totalCalls - successCalls,
        totalCostUsd: logs.reduce((a, r) => a + cost(r), 0),
        totalInputTokens: logs.reduce((a, r) => a + (r.input_tokens ?? 0), 0),
        totalOutputTokens: logs.reduce((a, r) => a + (r.output_tokens ?? 0), 0),
        avgLatencyMs:
          timed.length > 0
            ? timed.reduce((a, r) => a + (r.latency_ms ?? 0), 0) / timed.length
            : null,
        byCapability: Array.from(caps.values())
          .sort((a, b) => b.calls - a.calls)
          .map(({ latencySum, latencyCount, ...rest }) => ({
            ...rest,
            avgLatencyMs: latencyCount > 0 ? latencySum / latencyCount : null,
          })),
        byModel: Array.from(models.values()).sort((a, b) => b.calls - a.calls),
        byErrorKind: Array.from(errors.entries())
          .map(([errorKind, count]) => ({ errorKind, count }))
          .sort((a, b) => b.count - a.count),
        daily: Array.from(daily.values()),
        dailyDays,
        topUsers: topUsersRaw.map((u) => ({ ...u, displayName: names.get(u.principalId) ?? null })),
      },
    };
  });

export const adminAiUsageLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      limit: z.number().int().min(1).max(100).default(50),
      status: z.enum(["all", "failed"]).default("all"),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as AdminContext;
    if (!(await requireAdmin(ctx))) {
      return { error: "not_authorized" as const, rows: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let query = usageLog(supabaseAdmin)
      .select(
        "id, principal_id, capability, model, success, estimated_cost_usd, error_kind, latency_ms, input_tokens, output_tokens, created_at, principals(user_id)",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.status === "failed") query = query.eq("success", false);
    const { data: rows, error } = await query;

    if (error) {
      console.error("[admin/ai/usage-log] failed", error);
      return { error: "unknown" as const, rows: null };
    }

    type LogRow = {
      id: string;
      principal_id: string;
      capability: string;
      model: string;
      success: boolean;
      estimated_cost_usd: number;
      error_kind: string | null;
      latency_ms: number | null;
      input_tokens: number | null;
      output_tokens: number | null;
      created_at: string;
      principals: { user_id: string | null } | null;
    };
    const list = (rows ?? []) as LogRow[];
    const names = await displayNamesFor(
      supabaseAdmin,
      list.map((r) => r.principals?.user_id ?? r.principal_id),
    );

    return {
      error: null,
      rows: list.map((r) => {
        const userId = r.principals?.user_id ?? r.principal_id;
        const isKillSwitch = r.capability === KILL_SWITCH_CAPABILITY;
        return {
          ...r,
          user_id: userId,
          display_name: names.get(userId) ?? null,
          kind: isKillSwitch ? ("kill_switch" as const) : ("usage" as const),
          // Kill switch rows encode state in the cost column; never show it as spend.
          estimated_cost_usd: isKillSwitch ? 0 : Number(r.estimated_cost_usd || 0),
          kill_switch_enabled: isKillSwitch ? Number(r.estimated_cost_usd) === 1 : null,
        };
      }),
    };
  });

/** Current kill switch state, reconstructed from the latest toggle row. */
export const adminAiKillSwitchState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as AdminContext;
    if (!(await requireAdmin(ctx))) {
      return { error: "not_authorized" as const, state: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: row, error } = await usageLog(supabaseAdmin)
      .select("estimated_cost_usd, created_at, principal_id")
      .eq("capability", KILL_SWITCH_CAPABILITY)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("[admin/ai/kill-switch-state] failed", error);
      return { error: "unknown" as const, state: null };
    }

    const latest = row as {
      estimated_cost_usd: number;
      created_at: string;
      principal_id: string;
    } | null;
    const names = latest ? await displayNamesFor(supabaseAdmin, [latest.principal_id]) : new Map();
    return {
      error: null,
      state: {
        enabled: Number(latest?.estimated_cost_usd) === 1,
        changedAt: latest?.created_at ?? null,
        changedBy: latest ? (names.get(latest.principal_id) ?? null) : null,
      },
    };
  });

export const adminAiKillSwitch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      enabled: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as AdminContext;
    if (!(await requireAdmin(ctx))) {
      return { error: "not_authorized" as const, enabled: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Record the toggle intent as an audit row in ai_usage_log so the latest
    // state can be reconstructed by reading back through the log.
    const { error } = await usageLog(supabaseAdmin).insert({
      principal_id: ctx.userId,
      capability: KILL_SWITCH_CAPABILITY,
      model: "kill_switch",
      prompt_version: "kill_switch_v1",
      input_tokens: 0,
      output_tokens: 0,
      latency_ms: 0,
      estimated_cost_usd: data.enabled ? 1 : 0,
      success: true,
      error_kind: null,
    });

    if (error) {
      console.error("[admin/ai/kill-switch] failed", error);
      return { error: "unknown" as const, enabled: null };
    }

    return { error: null, enabled: data.enabled };
  });

/* ------------------------------------------------------------------ */
/* Admin-only server functions (Mission Control — System Health)      */
/* ------------------------------------------------------------------ */

type HealthContext = {
  supabase: import("@supabase/supabase-js").SupabaseClient;
  userId: string;
};

type HealthOverviewRow = {
  total_sessions_7d: number;
  stuck_lobby_sessions: number;
  frozen_active_sessions: number;
  avg_response_ms_7d: number | null;
  slow_question_sessions: number;
  completion_rate_7d: number | null;
};

type StuckLobbyRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  host_id: string;
  participant_count: number;
  minutes_stuck: number;
  created_at: string;
};

type FrozenActiveRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  current_question_index: number;
  current_question_started_at: string | null;
  participant_count: number;
  minutes_on_question: number;
};

type SlowQuestionRow = {
  question_id: string;
  question_text: string;
  session_code: string;
  current_question_index: number;
  answer_count: number;
  avg_response_ms: number;
  max_response_ms: number;
  pct_slow_answers: number;
};

type AnswerGapRow = {
  session_id: string;
  code: string;
  quiz_title: string;
  question_id: string;
  gap_seconds: number;
  participant_count: number;
  latest_answer_at: string;
};

async function requireHealthAdmin(context: HealthContext): Promise<boolean> {
  const { data: allowed, error } = await context.supabase.rpc("can", {
    p_action: "admin.health.stats",
    p_resource: null,
  });
  if (error) {
    console.error("[admin] Permission check failed", error.code);
    throw new Error("Admin access could not be checked. Try again.");
  }
  return allowed === true;
}

export const adminHealthOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as HealthContext;
    if (!(await requireHealthAdmin(ctx))) {
      return { error: "not_authorized" as const, overview: null };
    }
    // is_admin() checks auth.uid(), so retain the incoming user's JWT.
    const { data: row, error } = await ctx.supabase
      .rpc("admin_health_overview")
      .maybeSingle<HealthOverviewRow>();

    if (error || !row) {
      console.error("[admin/health/overview]", error?.code ?? "Missing overview");
      return { error: "unknown" as const, overview: null };
    }

    return {
      error: null,
      overview: {
        totalSessions7d: Number(row.total_sessions_7d ?? 0),
        stuckLobbySessions: Number(row.stuck_lobby_sessions ?? 0),
        frozenActiveSessions: Number(row.frozen_active_sessions ?? 0),
        avgResponseMs7d: row.avg_response_ms_7d != null ? Number(row.avg_response_ms_7d) : null,
        slowQuestionSessions: Number(row.slow_question_sessions ?? 0),
        completionRate7d: row.completion_rate_7d != null ? Number(row.completion_rate_7d) : null,
      },
    };
  });

export const adminHealthStuckLobby = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      minutesStuck: z.number().int().min(1).max(10080).default(15),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as HealthContext;
    if (!(await requireHealthAdmin(ctx))) {
      return { error: "not_authorized" as const, rows: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await (supabaseAdmin.rpc as any)(
      "admin_health_stuck_lobby_sessions",
      { p_minutes_stuck: data.minutesStuck },
    );

    if (error) {
      console.error("[admin/health/stuck-lobby] failed", error);
      return { error: "unknown" as const, rows: null };
    }

    return {
      error: null,
      rows: (rows as StuckLobbyRow[] | null) ?? [],
    };
  });

export const adminHealthFrozenActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      minutesStuck: z.number().int().min(1).max(10080).default(10),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as HealthContext;
    if (!(await requireHealthAdmin(ctx))) {
      return { error: "not_authorized" as const, rows: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await (supabaseAdmin.rpc as any)(
      "admin_health_frozen_active_sessions",
      { p_minutes_stuck: data.minutesStuck },
    );

    if (error) {
      console.error("[admin/health/frozen-active] failed", error);
      return { error: "unknown" as const, rows: null };
    }

    return {
      error: null,
      rows: (rows as FrozenActiveRow[] | null) ?? [],
    };
  });

export const adminHealthSlowQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      days: z.number().int().min(1).max(90).default(7),
      msThreshold: z.number().int().min(1000).max(3600000).default(60000),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as HealthContext;
    if (!(await requireHealthAdmin(ctx))) {
      return { error: "not_authorized" as const, rows: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await (supabaseAdmin.rpc as any)(
      "admin_health_slow_questions",
      { p_days: data.days, p_ms_threshold: data.msThreshold },
    );

    if (error) {
      console.error("[admin/health/slow-questions] failed", error);
      return { error: "unknown" as const, rows: null };
    }

    return {
      error: null,
      rows: (rows as SlowQuestionRow[] | null) ?? [],
    };
  });

export const adminHealthAnswerGaps = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      days: z.number().int().min(1).max(90).default(7),
      gapSeconds: z.number().int().min(60).max(86400).default(300),
    }),
  )
  .handler(async ({ data, context }) => {
    const ctx = context as HealthContext;
    if (!(await requireHealthAdmin(ctx))) {
      return { error: "not_authorized" as const, rows: null };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await (supabaseAdmin.rpc as any)(
      "admin_health_answer_gaps",
      { p_days: data.days, p_gap_seconds: data.gapSeconds },
    );

    if (error) {
      console.error("[admin/health/answer-gaps] failed", error);
      return { error: "unknown" as const, rows: null };
    }

    return {
      error: null,
      rows: (rows as AnswerGapRow[] | null) ?? [],
    };
  });
