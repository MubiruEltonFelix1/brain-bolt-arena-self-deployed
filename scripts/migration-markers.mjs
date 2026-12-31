// scripts/migration-markers.mjs
//
// Single source of truth for "is this migration applied on the live DB?"
//
// The live Supabase project has a partial supabase_migrations.* ledger (Lovable
// applies migrations outside CLI bookkeeping), so "applied or not" is only
// answerable by probing schema state. Each migration leaves a detectable
// marker; createMarkers() maps every file in supabase/migrations/ to a probe
// predicate that returns true iff the marker exists on the live DB.
//
// Convention: EVERY new migration gets an entry here. scripts/migrate.mjs
// never auto-applies a file that has no entry.
//
// Entry shape:
//   { file, marker, applied, guard?, guardNote? }
//     file     — exact filename in supabase/migrations/ (keyed against disk)
//     marker   — human description of the schema state that proves it ran
//     applied  — () => boolean, live SQL probe; true when the marker exists
//     guard    — optional () => boolean; when false, migrate.mjs SKIPS the
//                file with a warning instead of applying (e.g. GRANT to a
//                role that may not exist in the target DB)
//     guardNote— why the guard exists, printed when the guard blocks
//
// Chain-implied entries: migrations whose effect was later overwritten
// (submit_answer rewrites M5/M7/M8) probe the FINAL state instead. Because
// migrations apply strictly in filename order, the final version existing
// implies every earlier rewrite in the chain ran.
//
// Shared env/psql plumbing (loadEnv, findPsql) also lives here so
// scripts/check-migrations.mjs and scripts/migrate.mjs behave identically.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Reads KEY=VALUE lines from a .env-style file; missing file → {}.
 *  Surrounding double or single quotes on values are stripped
 *  (e.g. DATABASE_URL="postgresql://..." — psql cannot parse quoted URIs). */
export function loadEnv(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return vars;
}
/**
 * Resolves psql: PSQL_PATH env override first, then the known local
 * PostgreSQL installs, then PATH. Returns null when not found.
 */
export function findPsql() {
  if (process.env.PSQL_PATH) return process.env.PSQL_PATH;
  const candidates = [
    "C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe",
    "C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe",
    "psql",
  ];
  return candidates.find((p) => p === "psql" || existsSync(p)) ?? null;
}
function sleepSync(ms) {
  if (typeof Bun !== "undefined") {
    Bun.sleepSync(ms);
  } else {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  }
}
/** True for psql failures that are transient connection drops (pooler blips). */
function isTransientConnectionError(r) {
  const err = `${r.stderr || ""} ${r.error?.message || ""}`;
  return /closed the connection|terminated abnormally|connection reset|broken pipe|ECONNRESET|ETIMEDOUT|EPIPE/i.test(
    err,
  );
}
/**
 * Shared psql runner: `run(args, opts)` spawns psql (64MB buffer, UTF-8).
 * Read probes (q/yes) retry transient connection failures with backoff (up to
 * 3 retries after the first attempt) — the Supabase pooler occasionally drops
 * a session mid-burst. Callers that MUST NOT auto-retry (the migration apply
 * path — atomic per file) pass `{ retry: false }`.
 */
export function createPsqlRunner(psql, conn) {
  const run = (args, { retry = true } = {}) => {
    for (let attempt = 0; ; attempt++) {
      const r = spawnSync(psql, args, {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, PGCLIENTENCODING: "UTF8" },
      });
      if (r.status === 0 || !retry || attempt >= 3 || !isTransientConnectionError(r)) return r;
      sleepSync(500 * (attempt + 1));
    }
  };
  const q = (sql) => {
    const r = run([conn, "-t", "-A", "-c", sql]);
    const err = (r.stderr || "").trim();
    // Without ON_ERROR_STOP psql still exits 0 on a plain SQL error — surface
    // those as probe failures instead of a silent "marker absent".
    if (r.status !== 0 || /(^|\n)ERROR:|psql: error:/.test(err)) {
      throw new Error(`psql failed: ${err.slice(0, 300)}`);
    }
    return r.stdout.trim();
  };
  const yes = (sql) => q(sql) === "t";
  return { run, q, yes };
}
/**
 * Builds the marker list. `q(sql)` runs a query and returns trimmed stdout;
 * `yes(sql)` returns q(sql) === "t". Both are provided by the caller so the
 * same markers work in every script (and in tests, against a fake runner).
 */
export function createMarkers({ q, yes }) {
  const colExists = (table, column) =>
    yes(
      `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '${table}' AND column_name = '${column}')`,
    );
  const tableExists = (table) => yes(`SELECT to_regclass('public.${table}') IS NOT NULL`);
  const fnExists = (name) =>
    yes(
      `SELECT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = '${name}')`,
    );
  // Overload-agnostic on purpose. `can` has two overloads and only the 3-arg
  // one carries the Phase 8E `ai.*` branch, so the previous `LIMIT 1` read an
  // arbitrary overload and reported a false "not applied" for 8E. Matching any
  // overload keeps the intent (this text exists in one of them) without the
  // coin flip. Two LIKE notes, so the next needle is not a trap: `%` is
  // stripped from the needle because it would otherwise match anything, but
  // `_` is deliberately left in place — it is also a LIKE wildcard (any one
  // character), so a needle like `q_reveal_stages` still matches its literal
  // form and additionally matches hyphen/dot variants. That only ever widens
  // the match; it cannot make a present migration look absent.
  // A needle is interpolated into a single-quoted SQL literal, so any single
  // quote inside it must be doubled or the probe is unparseable. The
  // `run_autonomous_tick` marker passed `c.mode = 'scheduled'` and produced
  // `LIKE '%c.mode = 'scheduled'%'`, which is a syntax error — that migration
  // reported "probe failed" forever even though it was applied.
  const sqlLiteral = (s) => s.replace(/'/g, "''");
  const fnBodyLike = (name, needle) =>
    yes(
      `SELECT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = '${sqlLiteral(name)}' AND pg_get_functiondef(p.oid) LIKE '%${sqlLiteral(needle.replace(/%/g, ""))}%')`,
    );
  const constraintLike = (conname, needle) =>
    yes(
      `SELECT (pg_get_constraintdef(oid) LIKE '%${sqlLiteral(needle)}%') FROM pg_constraint WHERE conname = '${sqlLiteral(conname)}'`,
    );
  // pg_policies is a view: qual/with_check are the policy expressions as text.
  const policyLike = (table, policy, needle) =>
    yes(
      `SELECT (qual LIKE '%${sqlLiteral(needle)}%') FROM pg_policies WHERE schemaname = 'public' AND tablename = '${sqlLiteral(table)}' AND policyname = '${sqlLiteral(policy)}'`,
    );
  const indexExists = (table, index) =>
    yes(
      `SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = '${table}' AND indexname = '${index}')`,
    );
  const roleExists = (role) => yes(`SELECT to_regrole('${role}') IS NOT NULL`);
  // The final submit_answer (M9) returns TABLE(accepted boolean, new_streak int).
  // The superseded M5-era rewrites returned 5 columns. Its presence implies
  // the whole M5→M8 rewrite chain ran (filename order).
  const finalSubmitAnswer = () =>
    yes(
      `SELECT to_regprocedure('public.submit_answer(uuid,text,uuid,integer,integer)') IS NOT NULL AND pg_get_function_result('public.submit_answer(uuid,text,uuid,integer,integer)'::regprocedure) NOT LIKE '%correct_index integer%'`,
    );
  // Phase 7L-1 gate: can(uuid,text,uuid) resolves ownership principal-only.
  // 7K's body still carries the legacy `owner_id = v_user` fallback; 7L-1
  // removed it — so the fallback's ABSENCE is the distinctive 7L-1 marker
  // (the presence of principal_for_user alone is true from 7K onward).
  const canPrincipalOnly = () => {
    const body = q(`SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.can(uuid,text,uuid)')`);
    return body.includes("principal_for_user") && !body.includes("owner_id = v_user");
  };
  return [
    {
      file: "20260616133205_349cfb2b-f443-4ccf-a540-fda47f2bd793.sql",
      marker: "initial schema (answers table exists)",
      applied: () => tableExists("answers"),
    },
    {
      file: "20260616133217_1983c462-9eff-42f6-a24c-a7ed95420491.sql",
      marker: "anon cannot EXECUTE handle_new_user (REVOKE incl. PUBLIC — effective)",
      applied: () =>
        yes(`SELECT NOT has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')`),
    },
    {
      file: "20260617071325_9ad4f034-ca23-409b-a0d7-d0b18967afcd.sql",
      marker: "questions.point_value column exists",
      applied: () => colExists("questions", "point_value"),
    },
    {
      file: "20260618084857_05d788f9-7d99-4c13-9f0b-075c0641e56e.sql",
      marker: "participant_secrets table exists",
      applied: () => tableExists("participant_secrets"),
    },
    {
      file: "20260618091140_447bbbe6-267a-4a27-a400-c1108ce4e9b3.sql",
      marker: "submit_answer rewritten (superseded — final 2-col version present)",
      chain: true,
      applied: finalSubmitAnswer,
    },
    {
      file: "20260619203013_28ec30ed-f4cd-4f21-9aca-f1f18cdd7a82.sql",
      marker: "submit_answer body locks participants FOR UPDATE",
      applied: () => fnBodyLike("submit_answer", "FOR UPDATE"),
    },
    {
      file: "20260619203510_eef5bce1-385d-400b-b280-2a820624b32a.sql",
      marker: "submit_answer rewritten (superseded — final 2-col version present)",
      chain: true,
      applied: finalSubmitAnswer,
    },
    {
      file: "20260619203734_950e0edd-937d-4a1e-913e-d5e9028b347c.sql",
      marker: "submit_answer rewritten (superseded — final 2-col version present)",
      chain: true,
      applied: finalSubmitAnswer,
    },
    {
      file: "20260620134533_619582e5-bead-4e30-9bfd-18ab33a04403.sql",
      marker: "sessions.current_question_revealed column exists",
      applied: () => colExists("sessions", "current_question_revealed"),
    },
    {
      file: "20260701080655_78dbe8a7-8172-4093-9cb1-779e47f499c4.sql",
      marker: "questions.correct_lat column exists (geo answers)",
      applied: () => colExists("questions", "correct_lat"),
    },
    {
      file: "20260702065946_6aa4fc9b-7e40-40d1-b9aa-790ea6293824.sql",
      marker: "questions_question_type_check includes 'map_pin'",
      applied: () => constraintLike("questions_question_type_check", "map_pin"),
    },
    {
      file: "20260705140001_e175c25d-a848-42a6-85ce-562c150af465.sql",
      marker: "questions.accepted_answers column exists (text answers)",
      applied: () => colExists("questions", "accepted_answers"),
    },
    {
      file: "20260706052338_d9b272ac-b1a0-4915-9132-aa53f5512cc8.sql",
      marker: "quizzes.archived_at column exists",
      applied: () => colExists("quizzes", "archived_at"),
    },
    {
      file: "20260710144931_8a0ffaaa-9cb8-4be9-a003-cbf09eac74a5.sql",
      marker: "questions_question_type_check includes 'feedback'",
      applied: () => constraintLike("questions_question_type_check", "feedback"),
    },
    {
      file: "20260711170815_b5cedefd-e34e-4ed5-8630-99548277fc77.sql",
      marker: "is_authorized_host() exists",
      applied: () => fnExists("is_authorized_host"),
    },
    {
      file: "20260711191622_3d9acc14-fb8a-45ca-abb3-ac65c80ac611.sql",
      marker: "get_session_questions returns q_reveal_stages",
      applied: () => fnBodyLike("get_session_questions", "q_reveal_stages"),
    },
    {
      file: "20260711192108_a890fb62-2e54-4e27-a6d2-8aacd70142d8.sql",
      marker: "questions.audio_url column exists",
      applied: () => colExists("questions", "audio_url"),
    },
    {
      file: "20260711192436_4cfa9289-e1cd-44b0-a744-c5b0104ad6f7.sql",
      marker: "questions.reveal_stages column exists",
      applied: () => colExists("questions", "reveal_stages"),
    },
    {
      file: "20260712000930_947ff1a5-a3af-4e02-a04b-0210f492e762.sql",
      marker: "submit_ordering_answer exists",
      applied: () => fnExists("submit_ordering_answer"),
    },
    {
      file: "20260713073617_b76c7757-4253-44ba-95d6-f1837e6983f9.sql",
      marker: "get_server_time exists",
      applied: () => fnExists("get_server_time"),
    },
    {
      file: "20260717123221_4abecd53-b56d-4971-9ad9-2c1a2c9dd6f5.sql",
      marker: "host_authorizations table exists",
      applied: () => tableExists("host_authorizations"),
    },
    {
      file: "20260717132937_310af4c8-ce63-4880-8ef2-0b75dcd94332.sql",
      marker: "host_requests table exists",
      applied: () => tableExists("host_requests"),
    },
    {
      file: "20260717231622_092cc9cc-7ef3-443d-a8bb-a63b25d507ad.sql",
      marker: "branding_profiles table exists",
      applied: () => tableExists("branding_profiles"),
    },
    {
      // Chain-implied entry (same convention as the submit_answer rewrites).
      // This migration created `"<table> host only write"` as a single
      // RESTRICTIVE FOR ALL policy on quizzes/questions/sessions/leagues.
      //
      // 20260926120000_phase_9d2_rls_read_split.sql later DROPPED all four and
      // replaced each with separate INSERT/UPDATE/DELETE policies, because a
      // FOR ALL restrictive policy also restricts SELECT and that was breaking
      // the /join and /play read paths. The original policy therefore no longer
      // exists, which made the previous probe a permanent FALSE NEGATIVE — the
      // reason this file kept reporting as pending long after its effect was
      // live.
      //
      // The marker probes the FINAL state instead: the split policies present
      // and the superseded FOR ALL policies gone. Re-applying this file would
      // re-add the FOR ALL policies and undo the read-path fix, so it must stay
      // skipped.
      file: "20260718000327_470639c2-421a-4385-afd1-7c0b3abad4d3.sql",
      marker:
        "superseded by Phase 9D.2 — host-write policies split into INSERT/UPDATE/DELETE on quizzes/questions/sessions/leagues",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND policyname IN ('quizzes host only write','questions host only write','sessions host only write','leagues host only write'))` +
            ` AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND policyname IN ('quizzes host only insert','questions host only insert','sessions host only insert','leagues host only insert'))` +
            ` AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND policyname IN ('quizzes host only update','questions host only update','sessions host only update','leagues host only update'))` +
            ` AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND policyname IN ('quizzes host only delete','questions host only delete','sessions host only delete','leagues host only delete'))`,
        ),
      // MUST be chain-implied. Without this, both scripts treat the file as
      // PENDING on any database that lacks the 9D.2 split, `migrate.mjs` then
      // applies it (re-creating the four FOR ALL policies), re-probes, finds
      // its own post-condition false and exits 3 — having just reinstated the
      // read-path regression this entry exists to prevent. `chain: true` is the
      // only mechanism migrate.mjs and check-migrations.mjs consult to mean
      // "never auto-apply this".
      chain: true,
    },
    {
      file: "20260719074454_1e2dac64-043c-4dc1-b67f-3030bdf8da01.sql",
      marker: "league_quizzes table exists (league engine)",
      applied: () => tableExists("league_quizzes"),
    },
    {
      file: "20260721062436_83390109-801c-4898-914b-e4ab89dd5622.sql",
      marker: "profiles_username_lower_key index exists",
      applied: () => indexExists("profiles", "profiles_username_lower_key"),
    },
    {
      file: "20260722065824_3498ca47-9758-4c3d-8c7c-b369a2e5d24d.sql",
      marker: "competition_results table exists",
      applied: () => tableExists("competition_results"),
    },
    {
      file: "20260723061840_db66b11d-6690-4138-a182-34cf2c7f67f4.sql",
      marker: "Arena foundation columns, including the later publication-state replacement for is_arena",
      applied: () => colExists("quizzes", "difficulty") &&
        colExists("quizzes", "estimated_duration_minutes") &&
        colExists("quizzes", "play_count") &&
        (colExists("quizzes", "is_arena") || colExists("quizzes","arena_publication_status")),
      guard: () => !colExists("quizzes","arena_publication_status"),
      guardNote: "Never overwrite the current Arena publication policy with the original policy.",
    },
    {
      file: "20260724054750_c26f061d-2cff-444a-a088-72899710ae75.sql",
      marker: "competitions table exists",
      applied: () => tableExists("competitions"),
    },
    {
      file: "20260725055144_e5318870-7452-42f3-a4ca-6e5aa6361984.sql",
      marker: "sessions.paused_at column exists",
      applied: () => colExists("sessions", "paused_at"),
    },
    {
      file: "20260726074837_486021a1-2643-4d6a-bace-131af70da4b3.sql",
      marker: "record_competition_results ranks by joined_at ASC",
      applied: () => fnBodyLike("record_competition_results", "joined_at ASC"),
    },
    {
      file: "20260728075045_6aa58530-c3f0-4e16-b42c-609331385d08.sql",
      marker: "participants.avatar_id column exists",
      applied: () => colExists("participants", "avatar_id"),
    },
    {
      file: "20260731050859_f0d1db9e-aac2-4374-8915-a35ade9e5661.sql",
      marker: "get_arena_questions exists",
      applied: () => fnExists("get_arena_questions"),
    },
    {
      file: "20260801001013_6ad49913-7581-4876-b195-0270aaf5ec19.sql",
      marker: "competition_results.session_id is nullable",
      applied: () =>
        yes(
          `SELECT (is_nullable = 'YES') FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'competition_results' AND column_name = 'session_id'`,
        ),
    },
    {
      file: "20260803053004_70fe8b5d-77ad-439e-b2c3-116915c1599a.sql",
      marker: "competitions_session_id_key index exists",
      applied: () => indexExists("competitions", "competitions_session_id_key"),
    },
    {
      file: "20260804061631_5e70d437-a10f-46dc-bac7-d6b6764325a8.sql",
      marker: "sessions.autonomous column exists (pg_cron scheduler)",
      applied: () => colExists("sessions", "autonomous"),
    },
    {
      file: "20260804063722_d9ca50ca-6978-4543-8846-1717ad8cf7d7.sql",
      marker: "run_autonomous_tick handles scheduled-mode competitions",
      applied: () => fnBodyLike("run_autonomous_tick", "c.mode = 'scheduled'"),
    },
    {
      file: "20260805054014_05c6b7d6-00ee-4d06-86a6-de2cd2ece634.sql",
      marker: "prepare_competition_session_internal exists",
      applied: () => fnExists("prepare_competition_session_internal"),
    },
    {
      file: "20260805055746_783cfc6f-d791-4c24-877e-0fb6372ee0ca.sql",
      marker: "sessions_autonomous_live_idx index exists",
      applied: () => indexExists("sessions", "sessions_autonomous_live_idx"),
    },
    {
      file: "20260806054006_29e59c2b-898f-4c37-aa90-fe4a90c2f3de.sql",
      marker: "leagues.points_first column exists (standings v1)",
      applied: () => colExists("leagues", "points_first"),
    },
    {
      file: "20260807070037_bf982bb8-b6ca-4104-a5cf-678249dbcc2b.sql",
      marker: "result_claims table exists",
      applied: () => tableExists("result_claims"),
    },
    {
      file: "20260808062957_937c1550-67a4-4f23-a3da-fd5540e23753.sql",
      marker: "user_roles table exists (central role system)",
      applied: () => tableExists("user_roles"),
    },
    {
      file: "20260808063348_ff6ee7c2-a1cb-4d2c-a1d8-e70f4f1ee8f0.sql",
      marker: "user_roles has at least one RLS policy",
      applied: () =>
        yes(
          `SELECT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_roles')`,
        ),
    },
    {
      file: "20260808063412_bbb901a5-2bc4-4a27-b28c-e4f91f427076.sql",
      // The file REVOKEs FROM anon only — it does NOT revoke the default
      // PUBLIC grant, so anon's effective EXECUTE survives (via PUBLIC).
      // The verifiable effect is the direct grant's removal (proacl), and
      // that is what the marker tracks.
      marker:
        "anon direct EXECUTE grant on is_session_host removed (proacl; PUBLIC grant may remain)",
      applied: () =>
        yes(
          `SELECT (proacl::text NOT LIKE '%anon=X%') FROM pg_proc WHERE proname = 'is_session_host'`,
        ),
    },
    {
      file: "20260810193537_f38379d7-afb4-4c0e-bfc4-06693f6e665a.sql",
      marker: "lookup_game_code exists",
      applied: () => fnExists("lookup_game_code"),
    },
    {
      file: "20260812153611_1a313580-b6e4-449d-9704-67614c75459e.sql",
      marker: "'Admin can view all competitions' policy uses is_admin()",
      applied: () => policyLike("competitions", "Admin can view all competitions", "is_admin()"),
    },
    {
      file: "20260812153755_ff44b989-74a4-4dd8-82a9-22d470177d06.sql",
      marker: "admin_grant_host_authorization gated by is_admin()",
      applied: () => fnBodyLike("admin_grant_host_authorization", "is_admin()"),
    },
    {
      file: "20260812154432_d2b3420b-1786-4295-9eeb-727cf903b7f8.sql",
      marker: "can(text,uuid) overload exists",
      applied: () => yes(`SELECT to_regprocedure('public.can(text,uuid)') IS NOT NULL`),
      chain: true,
      guardNote: "superseded by Phase 7L-1+ (can() resolves via owner_principal_id; owner_id columns removed by 7L-3). Never auto-apply.",
    },
    {
      file: "20260812154453_c7029788-5833-4f10-b62f-a85766ea5798.sql",
      marker: "authenticated direct EXECUTE grant on can(uuid,text,uuid) removed (proacl)",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.can(uuid,text,uuid)'::regprocedure AND proacl::text LIKE '%authenticated=%')`,
        ),
    },
    {
      file: "20260812154514_64d7f7c8-86cc-4308-8c7d-d6421ac9aebc.sql",
      marker:
        "GRANT can() to supabase_read_only_user — superseded by the M51 REVOKE; assumed applied via chain",
      chain: true,
      applied: () =>
        yes(
          `SELECT COALESCE(has_function_privilege('supabase_read_only_user', 'public.can(uuid,text,uuid)', 'EXECUTE'), false)`,
        ),
    },
    {
      file: "20260812154527_5af190a4-7214-402c-a475-aaf83538fd8e.sql",
      marker: "supabase_read_only_user cannot EXECUTE can(uuid,text,uuid) (REVOKE) — superseded by later REVOKE chain",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid = 'public.can(uuid,text,uuid)'::regprocedure AND proacl::text LIKE '%supabase_read_only_user=%')`,
        ),
      chain: true,
      guardNote:
        "the supabase_read_only_user grant/revoke chain is superseded by Phase 7L+. Never auto-apply.",
    },
    {
      file: "20260814143826_24668753-686e-49cb-b007-4829713bd3ac.sql",
      marker: "principals table exists (principal abstraction)",
      applied: () => tableExists("principals"),
    },
    {
      file: "20260815084838_fc767187-cb07-413b-8d73-e4d418de99a3.sql",
      marker: "branding_profiles.owner_principal_id column exists",
      applied: () => colExists("branding_profiles", "owner_principal_id"),
    },
    {
      file: "20260815085505_b67e4814-0275-48ee-bb38-5e114f3f6a1b.sql",
      marker: "leagues.owner_principal_id column exists",
      applied: () => colExists("leagues", "owner_principal_id"),
    },
    {
      file: "20260815135413_261d048d-ebd6-43af-8491-c165654982ca.sql",
      marker: "quizzes.owner_principal_id column exists",
      applied: () => colExists("quizzes", "owner_principal_id"),
    },
    {
      file: "20260816120000_43048aa5-07b8-466b-9e73-487a0e56280c.sql",
      marker: "competitions.owner_principal_id column exists (Phase 7K)",
      applied: () => colExists("competitions", "owner_principal_id"),
    },
    {
      file: "20260816124500_phase_7l_authorization_completion.sql",
      marker: "can() resolves ownership principal-only (no owner_id fallback) (Phase 7L-1)",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('branding_profiles','leagues','quizzes','competitions') AND column_name = 'owner_id')`,
        ),
      chain: true,
      guardNote: "superseded by Phase 7L-3 (owner_id columns removed); its integrity check references gone columns. Never auto-apply.",
    },
    {
      file: "20260816130000_phase_7l_retire_sync_triggers.sql",
      marker: "quizzes_sync_owner_principal_trg absent (Phase 7L-2, 7L-1 confirmed)",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'quizzes_sync_owner_principal_trg')`,
        ),
    },
    {
      file: "20260816131500_phase_7l_retire_owner_id_columns.sql",
      marker: "owner_id column absent on all 4 ownership tables (Phase 7L-3)",
      applied: () =>
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('branding_profiles','leagues','quizzes','competitions') AND column_name = 'owner_id')`,
        ),
    },
    {
      file: "20260817060000_3f7c9d21-8e4b-4a5c-9d3e-2b1a0f6c8d4e.sql",
      marker: "mcp_idempotency_keys table exists (Phase 8B)",
      applied: () => tableExists("mcp_idempotency_keys"),
    },
    {
      file: "20260817120000_admin_statistics_timeseries.sql",
      marker: "admin_stats_timeseries exists",
      applied: () => fnExists("admin_stats_timeseries"),
    },
    {
      file: "20260817130000_admin_statistics_insights.sql",
      marker: "admin_session_funnel exists",
      applied: () => fnExists("admin_session_funnel"),
    },
    {
      file: "20260818090000_phase_8d_mcp_league_reads.sql",
      marker: "mcp_league_standings + mcp_league_overview wrappers exist (Phase 8D)",
      applied: () =>
        yes(
          `SELECT to_regprocedure('public.mcp_league_standings(uuid,uuid)') IS NOT NULL AND to_regprocedure('public.mcp_league_overview(uuid,uuid)') IS NOT NULL`,
        ),
    },
    {
      file: "20260820090000_phase_8e_geo_region_grading.sql",
      marker: "questions.geo_region column exists (Phase 8E)",
      applied: () => colExists("questions", "geo_region"),
    },
    {
      file: "20260821090000_question_playable_flag.sql",
      marker: "questions.is_playable column exists (question playable flag)",
      applied: () => colExists("questions", "is_playable"),
    },
    {
      file: "20260822120000_phase_8e_ai_question_builder.sql",
      marker: "ai_usage_log table exists + ai.* branch in public.can() (Phase 8E AI Builder)",
      applied: () => tableExists("ai_usage_log") && fnBodyLike("can", "ai.generate_questions"),
    },
    {
      // Phase 21 replaced three functions rather than creating anything new, so
      // there is no table or column to probe. `fnExists` would be a FALSE
      // POSITIVE here: reveal_current_question and end_question_early existed
      // before this migration. The distinctive change is the added
      // `p_expected_started_at` parameter, which changes the function's
      // identity arguments — so the 2-arg signature is the marker.
      file: "20260823090000_phase_21_hosted_session_expiration.sql",
      marker:
        "reveal_current_question + end_question_early accept p_expected_started_at (Phase 21 stale-state guard)",
      applied: () =>
        yes(
          `SELECT to_regprocedure('public.reveal_current_question(uuid,timestamp with time zone)') IS NOT NULL AND to_regprocedure('public.end_question_early(uuid,timestamp with time zone)') IS NOT NULL`,
        ),
    },
    {
      file: "20260823120000_phase_9b_arena_publication_platform.sql",
      marker:
        "arena_run_answers + platform_settings tables and quizzes.arena_category column exist (Phase 9B Arena publication)",
      applied: () =>
        tableExists("arena_run_answers") &&
        tableExists("platform_settings") &&
        colExists("quizzes", "arena_category"),
    },
    {
      // Phase 9D.2 P0-C. The marker is the split itself: the four `FOR ALL`
      // restrictive policies are gone and replaced by 12 per-command policies.
      // Probing a *read* is not possible from the migration runner (it connects
      // as postgres, which is not subject to RLS), so the shape IS the marker.
      file: "20260926120000_phase_9d2_rls_read_split.sql",
      marker:
        "sessions/quizzes/questions/leagues restrictive policies split into INSERT/UPDATE/DELETE (Phase 9D.2 P0-C read/write split)",
      applied: () =>
        yes(
          `SELECT count(*) = 12 AND bool_and(permissive = 'RESTRICTIVE' AND cmd IN ('INSERT','UPDATE','DELETE'))
             FROM pg_policies
            WHERE schemaname = 'public'
              AND policyname IN (
                'sessions host only insert','sessions host only update','sessions host only delete',
                'quizzes host only insert','quizzes host only update','quizzes host only delete',
                'questions host only insert','questions host only update','questions host only delete',
                'leagues host only insert','leagues host only update','leagues host only delete')`,
        ) &&
        yes(
          `SELECT count(*) = 0 FROM pg_policies WHERE schemaname = 'public' AND policyname IN ('sessions host only write','quizzes host only write','questions host only write','leagues host only write')`,
        ),
    },
    {
      // Phase 9D.2 P0-D. Marker: the two batching RPCs + the idempotency column.
      file: "20260926130000_phase_9d2_rpc_batching.sql",
      marker:
        "finalize_league + auto_assign_teams RPCs and sessions.league_finalized_at exist (Phase 9D.2 P0-D)",
      applied: () =>
        colExists("sessions", "league_finalized_at") &&
        yes(
          `SELECT to_regprocedure('public.finalize_league(uuid)') IS NOT NULL AND to_regprocedure('public.auto_assign_teams(uuid)') IS NOT NULL`,
        ),
    },
    {
      // Phase 9D.2 P0-B. Marker: helper exists AND pg_cron is installed.
      // Intentionally catalog-only: probing `cron.job` directly would be a
      // PARSE error on a database where the extension is absent (relation
      // resolution happens at parse time — a to_regclass() guard in the same
      // statement does not help), and the probe helper throws on SQL errors.
      file: "20260926140000_phase_9d2_scheduler.sql",
      marker:
        "advance_question_if_unadvanced helper + pg_cron installed (cron schema present) (Phase 9D.2 P0-B)",
      applied: () =>
        yes(
          `SELECT to_regprocedure('public.advance_question_if_unadvanced(uuid,timestamp with time zone,text)') IS NOT NULL`,
        ) &&
        yes(
          `SELECT EXISTS (SELECT 1 FROM pg_namespace n JOIN pg_class c ON c.relnamespace = n.oid WHERE n.nspname = 'cron' AND c.relname = 'job')`,
        ),
    },
    {
      // Phase 9D.2 P0-A. Marker: the three gameplay triggers exist, the three
      // high-frequency tables are OUT of the WAL publication, and the private
      // session topic has exactly one receive policy and no client publish path.
      file: "20260926150000_phase_9d2_broadcast_transport.sql",
      guard: () => false,
      guardNote: "Realtime transport changes require a separate rollout with browser delivery checks.",
      marker:
        "gameplay broadcast triggers + realtime.messages session read policy (Phase 9D.2 P0-A)",
      applied: () =>
        yes(
          `SELECT count(*) = 3 FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('participants_broadcast_game_event','answers_broadcast_game_event','teams_broadcast_game_event')`,
        ) &&
        yes(
          `SELECT count(*) = 1 FROM pg_policies WHERE schemaname = 'realtime' AND tablename = 'messages' AND cmd = 'SELECT'`,
        ),
    },
    {
      // Phase 9D.2 P0-B follow-up: late tick reveals AND advances in one run.
      file: "20260926160000_phase_9d2_scheduler_same_tick_advance.sql",
      marker:
        "run_autonomous_tick advances in the same tick after a late reveal (Phase 9D.2 P0-B follow-up)",
      applied: () =>
        yes(
          `SELECT count(*) > 0 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'run_autonomous_tick'
              AND p.prosrc LIKE '%revealed_advanced%'`,
        ),
    },
    {
      // Phase 9D.2b transitional fallback: the WAL publication is restored
      // while browser-side broadcast decoding is unverified.
      file: "20260926170000_phase_9d2_transitional_fallback.sql",
      chain: true,
      guard: () => false,
      guardNote: "Realtime transport changes require a separate rollout with browser delivery checks.",
      marker:
        "supabase_realtime publication restored to answers+participants+sessions+teams (Phase 9D.2b transitional fallback)",
      applied: () =>
        yes(
          `SELECT count(*) = 4 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename IN ('answers','participants','sessions','teams')`,
        ),
    },
    {
      // Phase 9E. Both claim-minting functions are SECURITY DEFINER with
      // `search_path` pinned to 'public', which hid the pgcrypto extension
      // living in `extensions`; every "Save this result" call therefore died
      // with 42883. The distinctive change is the schema-qualified call, so
      // that is what the marker probes - `fnExists` would be a false positive
      // because both functions already existed.
      file: "20260927090000_phase_9e_claim_token_pgcrypto.sql",
      marker:
        "create_session_claim/create_arena_claim schema-qualify pgcrypto as extensions.gen_random_bytes (Phase 9E claim-token fix)",
      applied: () =>
        yes(
          `SELECT count(*) = 2 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public'
               AND p.proname IN ('create_session_claim', 'create_arena_claim')
               AND p.prosrc LIKE '%extensions.gen_random_bytes%'`,
        ),
    },
    {
      file: "20260928000000_phase_10_email_communications.sql",
      marker:
        "campaigns, campaign_recipients, email_subscriptions, email_suppressions, audit_logs tables exist (Phase 10 Email & Communications)",
      applied: () =>
        tableExists("campaigns") &&
        tableExists("campaign_recipients") &&
        tableExists("email_subscriptions") &&
        tableExists("email_suppressions") &&
        tableExists("audit_logs"),
    },
    {
      file: "20261001120000_phase_10_ai_quiz_prep.sql",
      marker: "prep_documents/prep_jobs/prep_job_stages/prep_sources/prep_drafts tables + ai_usage_log job_id/stage + ai.prep.* can() arm (Phase 10 AI Quiz Prep)",
      applied: () =>
        tableExists("prep_documents") &&
        tableExists("prep_jobs") &&
        tableExists("prep_job_stages") &&
        tableExists("prep_sources") &&
        tableExists("prep_drafts") &&
        colExists("ai_usage_log", "job_id") &&
        colExists("ai_usage_log", "stage") &&
        fnBodyLike("can", "Phase 10 AI Quiz Preparation"),
    },
    {
      file: "20261003000000_phase_11_featured_quiz_catalogue.sql",
      marker: "featured_quiz_metadata table + admin_featured_quiz_metadata RPCs (Phase 11 Featured Quiz Catalogue)",
      applied: () =>
        tableExists("featured_quiz_metadata") &&
        fnExists("admin_featured_quiz_metadata_set") &&
        fnExists("admin_featured_quiz_metadata_get") &&
        fnExists("admin_arena_quiz_update"),
    },
    {
      file: "20261004000000_phase_11_premier_league_quiz.sql",
      marker: "Premier League 2026/27 quiz data + featured_quiz_metadata row (Phase 11 launch quiz)",
      applied: () =>
        yes(
          `SELECT EXISTS (SELECT 1 FROM public.quizzes WHERE id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890')`,
        ) &&
        yes(
          `SELECT EXISTS (SELECT 1 FROM public.featured_quiz_metadata WHERE quiz_id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890')`,
        ),
    },
    {
      file: "20260929000000_admin_system_health.sql",
      marker: "admin_health_overview() exists (Phase 11 Admin System Health)",
      applied: () => fnExists("admin_health_overview"),
    },
    {
      file: "20261002000000_phase_10_ai_quiz_prep_topic_support.sql",
      marker: "prep_jobs.topic column exists (Phase 10 AI Quiz Prep topic support)",
      applied: () => colExists("prep_jobs", "topic"),
    },
    {
      file: "20261005000000_fix_admin_platform_stats.sql",
      marker: "admin_platform_stats() recreated (fix for dropped quizzes.is_arena column)",
      applied: () => fnExists("admin_platform_stats"),
    },
    {
      file: "20261006000000_phase_9d2c_client_broadcast_optimization.sql",
      guard: () => false,
      guardNote: "Realtime transport changes require a separate rollout with browser delivery checks.",
      marker:
        "game:join broadcast enriched; answers/participants/teams removed from supabase_realtime (Phase 9D.2c)",
      applied: () =>
        yes(
          `SELECT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'sessions')` +
            ` AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename IN ('answers','participants','teams'))`,
        ) &&
        fnBodyLike("tg_broadcast_game_event", "nickname"),
    },
    {
      file: "20261007000000_phase_12_quiz_sections.sql",
      marker:
        "quizzes.question_flow + questions.section_id columns and quiz_sections table (Phase 12 quiz sections)",
      applied: () =>
        colExists("quizzes", "question_flow") &&
        colExists("questions", "section_id") &&
        tableExists("quiz_sections"),
    },
    {
      file: "20261008000000_phase_12_session_snapshot.sql",
      marker:
        "sessions.presentation_mode and sessions.section_snapshot columns (Phase 12 session snapshots)",
      applied: () =>
        colExists("sessions", "presentation_mode") && colExists("sessions", "section_snapshot"),
    },
    {
      file: "20261009000000_phase_12_competition_rpc_snapshot.sql",
      marker:
        "prepare_competition_session_internal sets presentation_mode and section_snapshot (Phase 12 competition RPC snapshot)",
      applied: () => fnBodyLike("prepare_competition_session_internal", "section_snapshot"),
    },
    {
      file: "20261010000001_phase_12_atomic_session_creation.sql",
      guard: () => false,
      guardNote: "Unrecorded historical session RPC. Confirm compatibility before adopting.",
      marker:
        "public.create_categorized_session RPC exists (Phase 12 atomic session creation)",
      applied: () => fnExists("create_categorized_session"),
    },
    {
      // Phase 9B reconciliation. Marker: is_arena column and quizzes_is_arena_idx
      // are gone, and the public read policy uses the 9B effective formula.
      file: "20261011000001_phase_9b_arena_is_arena_reconciliation.sql",
      marker:
        "quizzes.is_arena and quizzes_is_arena_idx removed; public read policy uses arena_publication_status formula (Phase 9B reconciliation)",
      applied: () =>
        !colExists("quizzes", "is_arena") &&
        yes(
          `SELECT count(*) = 0 FROM pg_class c
             JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = 'quizzes_is_arena_idx'`,
        ) &&
        yes(
          `SELECT pg_get_expr(polqual, polrelid) NOT LIKE '%is_arena%' AND pg_get_expr(polqual, polrelid) LIKE '%arena_publication_status%'
             FROM pg_policy p
             JOIN pg_class c ON c.oid = p.polrelid
            WHERE p.polrelid='public.quizzes'::regclass AND p.polname = 'Arena quizzes are publicly readable'`,
        ),
    },
    {
      file: "20261010000000_open_hosting_setting.sql",
      marker:
        "platform_settings.open_hosting_enabled + admin_set_open_hosting + is_open_hosting_enabled wired into host gates",
      applied: () =>
        colExists("platform_settings", "open_hosting_enabled") &&
        fnExists("is_open_hosting_enabled") &&
        fnExists("admin_set_open_hosting") &&
        fnBodyLike("is_authorized_host", "is_open_hosting_enabled") &&
        fnBodyLike("enforce_host_authorization", "is_open_hosting_enabled") &&
        fnBodyLike("can", "is_open_hosting_enabled"),
    },
    {
      file: "20261011000000_lobby_reactions.sql",
      marker: "send_lobby_reaction() RPC broadcasts lobby:reaction on private session channel",
      applied: () => fnExists("send_lobby_reaction"),
    },
    {
      file: "20261012000000_confidence_level_settings.sql",
      marker:
        "sessions.game_mode, participants.confidence_streak, answers.confidence_level columns, user_preferences table + submit_answer_confidence RPC (Confidence Level + Settings)",
      applied: () =>
        colExists("sessions", "game_mode") &&
        colExists("participants", "confidence_streak") &&
        colExists("answers", "confidence_level") &&
        tableExists("user_preferences") &&
        fnExists("submit_answer_confidence"),
    },
    {
      file: "20261220000000_confidence_game_engine.sql",
      marker:
        "submit_answer_confidence accepts JSON answer payloads and delegates grading to evaluate_question_answer (Confidence Level game-engine integration)",
      applied: () =>
        yes(
          "SELECT to_regprocedure('public.submit_answer_confidence(uuid,text,uuid,jsonb,text,integer)') IS NOT NULL",
        ) && fnBodyLike("submit_answer_confidence", "evaluate_question_answer"),
    },
    {
      file: "20261220010000_confidence_additive_scoring.sql",
      marker:
        "submit_answer_confidence preserves standard engine points and applies a fixed +40/-40 Confident adjustment",
      applied: () =>
        fnExists("submit_answer_confidence_replacement_v1") &&
        fnBodyLike("submit_answer_confidence", "v_base_points + v_adjustment"),
    },
    {
      // The read-policy fix is part of the marker: the world-readable
      // "leagues read all" policy must be gone, not only the new tables present.
      file: "20261221090000_league_foundation.sql",
      marker:
        "league_registrations + league_codes tables, league_effective_status(), and \"leagues read all\" replaced by role-scoped read policies",
      applied: () =>
        tableExists("league_registrations") &&
        tableExists("league_codes") &&
        fnExists("league_effective_status") &&
        yes(
          `SELECT NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'leagues' AND policyname = 'leagues read all') AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'leagues' AND policyname = 'leagues read public anon')`,
        ),
    },
    {
      file: "20261221090100_league_registration_rpcs.sql",
      marker:
        "league page, registration, registrant, league-code and public-listing RPCs exist (get_league_public, register_for_league, resolve_league_code, list_public_leagues)",
      applied: () =>
        fnExists("get_league_public") &&
        fnExists("get_league_matchdays") &&
        fnExists("register_for_league") &&
        fnExists("set_league_registrant_status") &&
        fnExists("rotate_league_code") &&
        fnExists("resolve_league_code") &&
        fnExists("list_public_leagues"),
    },
    {
      // get_league_standings keeps its signature (the 8D marker probes the
      // MCP wrapper by signature), so the body is the marker.
      file: "20261221090200_league_official_standings.sql",
      marker:
        "get_league_table exists and get_league_standings + get_my_leagues delegate to it (official = registered only)",
      applied: () =>
        fnExists("get_league_table") &&
        fnBodyLike("get_league_standings", "get_league_table") &&
        fnBodyLike("get_my_leagues", "get_league_table"),
    },
    {
      file: "20261221090300_league_matchday.sql",
      marker:
        "start_league_matchday + get_session_league_context exist and authenticated can no longer EXECUTE prepare_competition_session_internal",
      applied: () =>
        fnExists("start_league_matchday") &&
        fnExists("cancel_league_matchday") &&
        fnExists("get_session_league_context") &&
        yes(
          `SELECT NOT has_function_privilege('authenticated', 'public.prepare_competition_session_internal(uuid,boolean)', 'EXECUTE')`,
        ),
    },
    {
      file: "20261223090000_arena_review_and_starter_quizzes.sql",
      marker: "pending_review Arena status (hosts apply, admins publish) + starter Arena quizzes",
      applied: () =>
        constraintLike("quizzes_arena_publication_status_check", "pending_review") &&
        yes(`SELECT EXISTS (SELECT 1 FROM public.quizzes WHERE id = 'b0a7e5ea-0000-4000-8000-000000000001')`),
    },
    {
      file: "20261223100000_fix_arena_sections.sql",
      marker: "get_arena_quizzes_by_section reads through alias g (fixes 42702 on featured/new/hard_mode)",
      applied: () => fnBodyLike("get_arena_quizzes_by_section", "JOIN public.quizzes qz ON qz.id = g.id"),
    },
    {
      file: "20261224090000_arena_play_tracking.sql",
      marker: "arena_plays log + triggers on result_claims/competition_results + admin_arena_stats()",
      applied: () => tableExists("arena_plays") && fnExists("admin_arena_stats"),
    },
    {
      file: "20261222090000_question_shares.sql",
      marker: "question_shares table + send/list/accept/decline question share RPCs (host collaboration)",
      applied: () =>
        tableExists("question_shares") &&
        fnExists("send_question_share") &&
        fnExists("accept_question_share") &&
        fnExists("decline_question_share"),
    },
    {
      file: "20261225000000_arena_search.sql",
      marker: "search_arena_quizzes(text,jsonb,integer,integer) with ranked search",
      applied: () => yes("SELECT to_regprocedure('public.search_arena_quizzes(text,jsonb,integer,integer)') IS NOT NULL") &&
        fnBodyLike("search_arena_quizzes", "v_sort"),
    },
    {
      file: "20261226230905_restore_ai_prep_permissions.sql",
      marker: "Explicit AI prep actions and destination quiz ownership",
      applied: () => fnBodyLike("can", "elsif p_action in ('ai.prep_document', 'ai.prep_job'") &&
        fnBodyLike("can", "q.owner_principal_id = j.owner_principal_id"),
    },
    {
      file: "20261226230912_admin_access_repair.sql",
      marker: "Caller-bound can wrapper, restricted resolver and health reports",
      applied: () => yes(`SELECT
        (SELECT prosecdef AND prosrc LIKE '%public.can(auth.uid(), p_action, p_resource)%'
           FROM pg_proc WHERE oid=to_regprocedure('public.can(text,uuid)'))
        AND NOT EXISTS (
          SELECT 1 FROM (VALUES
            ('public.can(text,uuid)',true),
            ('public.can(uuid,text,uuid)',false),
            ('public.admin_health_overview()',true),
            ('public.admin_health_answer_gaps(integer,integer)',false),
            ('public.admin_health_slow_questions(integer,integer)',false),
            ('public.admin_health_frozen_active_sessions(integer)',false),
            ('public.admin_health_stuck_lobby_sessions(integer)',false)
          ) AS targets(sig,client)
          WHERE to_regprocedure(sig) IS NULL
            OR has_function_privilege('anon',to_regprocedure(sig),'execute')
            OR has_function_privilege('authenticated',to_regprocedure(sig),'execute') IS DISTINCT FROM client
            OR (NOT client AND NOT has_function_privilege('service_role',to_regprocedure(sig),'execute'))
        )`),
    },
    {
      file: "20261227090000_arena_comparison.sql",
      marker: "Arena comparison and best scores",
      applied: () => yes("SELECT to_regprocedure('public.arena_comparison(uuid,uuid,text)') IS NOT NULL AND to_regclass('public.arena_best_scores') IS NOT NULL"),
    },
    {
      file: "20261227090100_arena_challenges.sql",
      marker: "Three playable Arena challenges",
      applied: () => yes("SELECT count(distinct quiz_id)=3 FROM public.questions WHERE is_playable AND quiz_id IN ('bb110000-0000-4000-8000-000000000001','bb110000-0000-4000-8000-000000000002','bb110000-0000-4000-8000-000000000003')"),
      guard: () => false,
      guardNote: "Editorial content must be reviewed before publishing or replaying.",
    },
    {
      file: "20261228090000_live_game_counts.sql",
      marker: "Live counts exclude lobbies",
      applied: () => yes("SELECT count(*)=2 FROM pg_proc WHERE oid IN (to_regprocedure('public.admin_platform_stats()'),to_regprocedure('public.list_public_leagues()')) AND prosrc LIKE '%status IN (''active'',''question_results'')%'"),
    },
    {
      file: "20261228090100_restore_branding_create.sql",
      marker: "Branding creation policy",
      applied: () => yes("SELECT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='branding_profiles' AND cmd='INSERT' AND 'authenticated'=ANY(roles) AND with_check LIKE '%current_principal_id()%branding.create%')"),
    },
    {
      file: "20261228120000_live_activity_window.sql",
      marker: "24-hour live activity window",
      applied: () => yes("SELECT count(*)=3 FROM pg_proc WHERE oid IN (to_regprocedure('public.admin_platform_stats()'),to_regprocedure('public.list_public_leagues()'),to_regprocedure('public.admin_live_sessions()')) AND prosrc LIKE '%current_question_started_at >= now() - interval ''24 hours''%'"),
    },
    {
      file: "20261229090000_brainbolt_play.sql",
      marker: "BrainBolt Play private games and authenticated RPC",
      applied: () => yes(`SELECT EXISTS (SELECT FROM pg_class WHERE oid=to_regclass('public.bolt_games') AND relrowsecurity)
        AND has_function_privilege('authenticated',to_regprocedure('public.bolt_play(text,uuid,integer,integer)'),'execute')
        AND NOT has_function_privilege('anon',to_regprocedure('public.bolt_play(text,uuid,integer,integer)'),'execute')`),
    },
    {
      file: "20261230090000_arena_discovery.sql",
      marker: "Public Arena creator groups and recent completions",
      applied: () => yes("SELECT to_regprocedure('public.arena_discovery()') IS NOT NULL"),
    },
    {
      file: "20261230090100_arena_six_challenges.sql",
      marker: "Six new Arena quizzes with eight playable questions each",
      applied: () => yes("SELECT count(*)=6 FROM (SELECT quiz_id FROM public.questions WHERE quiz_id::text LIKE 'bb160000-0000-4000-8000-%' AND is_playable GROUP BY quiz_id HAVING count(*)>=8) q"),
      guard: () => false,
      guardNote: "Review editorial content before publishing.",
    },
    {
      file: "20261231180000_show_controls.sql",
      marker: "Live presentation controls and verified reactions",
      applied: () => yes("SELECT to_regprocedure('public.show_control(uuid,integer,text)') IS NOT NULL AND to_regprocedure('public.show_reaction(uuid,integer,uuid,text,text)') IS NOT NULL"),
    },
    {
      file: "20261231190000_live_environments.sql",
      marker: "Session environments and live artwork",
      applied: () => yes("SELECT to_regprocedure('public.set_live_environment(uuid,jsonb)') IS NOT NULL AND EXISTS (SELECT 1 FROM storage.buckets WHERE id='live-scenes')"),
    },
    {
      file: "20261231200000_host_workspace.sql",
      marker: "Host preferences, session labels and owner reports",
      applied: () => yes("SELECT to_regprocedure('public.host_session_report(uuid)') IS NOT NULL AND to_regclass('public.host_preferences') IS NOT NULL"),
    },
    {
      file: "20261231090000_baraka.sql",
      marker: "baraka",
      applied: () => yes("SELECT to_regprocedure('public.baraka_game(text,uuid,jsonb)') is not null AND to_regclass('public.baraka_fans') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231100000_baraka_slide_counts.sql",
      marker: "baraka slide counts",
      applied: () => yes("SELECT exists(select from pg_constraint where conrelid=to_regclass('public.baraka_editions') and conname='baraka_editions_questions_check' and pg_get_constraintdef(oid) like '%60%')"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231120000_spotlight_analytics.sql",
      marker: "spotlight analytics",
      applied: () => yes("SELECT to_regprocedure('public.admin_spotlight_stats(integer)') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231130000_rewind_spotlight.sql",
      marker: "rewind spotlight",
      applied: () => yes("SELECT to_regprocedure('public.rewind_game(text,uuid,jsonb)') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231140000_premier_spotlight.sql",
      marker: "premier spotlight",
      applied: () => yes("SELECT to_regprocedure('public.premier_game(text,uuid,jsonb)') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231150000_ai_lab.sql",
      marker: "ai lab",
      applied: () => yes("SELECT to_regprocedure('public.ai_lab(text,uuid,jsonb)') is not null AND to_regclass('public.ai_lab_runs') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231160000_bolt_preferences.sql",
      marker: "bolt preferences",
      applied: () => yes("SELECT to_regclass('public.bolt_preferences') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231170000_live_lobby.sql",
      marker: "live lobby",
      applied: () => yes("SELECT to_regprocedure('public.live_lobby_action(uuid,uuid,text,text,text)') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231210000_host_manual_progression.sql",
      marker: "host manual progression",
      applied: () => yes("SELECT exists(select from pg_proc where oid=to_regprocedure('public.run_autonomous_tick()') and prosrc like '%AND s.autonomous IS TRUE%' and prosrc not like '%NOT s.autonomous%')"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231220000_live_answer_clock.sql",
      marker: "live answer clock",
      applied: () => yes("SELECT to_regprocedure('private.live_elapsed_ms(uuid,uuid,integer)') is not null and (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 'submit_%' and prosrc like '%private.live_elapsed_ms(%')=6"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
    {
      file: "20261231230000_event_operations.sql",
      marker: "live event operations",
      applied: () => yes("SELECT to_regprocedure('public.event_monitor()') is not null"),
      guard: () => false,
      guardNote: "Review and apply this migration explicitly.",
    },
  ].sort((a, b) => a.file.localeCompare(b.file));
}
