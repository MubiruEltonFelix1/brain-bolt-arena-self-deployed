# Phase 9B — Arena Publication Platform: schema reference & live state

Migration: `supabase/migrations/20260823120000_phase_9b_arena_publication_platform.sql` (1226 lines)
Marker probe: `arena_run_answers` + `platform_settings` + `quizzes.arena_category` exist

## What 9B adds

| Area | Object | Purpose |
|------|--------|---------|
| Quiz columns | `arena_publication_status` | Creator axis: draft | published | hidden | archived (default `draft`) |
| Quiz columns | `arena_admin_status` | Admin axis: visible | hidden (default `visible`) |
| Quiz columns | `arena_published_at` | Stamped on transition to `published`; powers New section |
| Quiz columns | `arena_featured_rank` | Lower = earlier in Featured; null = not featured |
| Quiz columns | `arena_category` | Free-text category bucket |
| Quiz columns | `tags` | Semicolon-separated tags |
| Quiz columns | `tags_tsv` | Generated tsvector (title A / description B / category C / tags D) |
| Indexes | `quizzes_arena_listing_idx` | Partial index for listing + sorting |
| Indexes | `quizzes_arena_published_at_idx` | Newest-first published listing |
| Indexes | `quizzes_arena_category_idx` | Category filter |
| Indexes | `quizzes_arena_tags_tsv_idx` | GIN full-text over tags_tsv |
| Table | `platform_settings` | Single row (id=1): `arena_open` on/off switch + closed message |
| Table | `arena_moderation_log` | Admin-only audit of Arena actions |
| Table | `arena_run_answers` | Per-question answer rows per Arena run (run_id, question_id PK) |
| RLS | "Arena quizzes are publicly readable" | Select gate on `quizzes` for anon/authenticated |
| RPCs | `get_arena_quizzes`, `get_arena_quiz_detail`, `get_arena_questions` | Public read path |
| RPCs | `get_arena_platform_state`, `search_arena_quizzes`, `get_arena_quizzes_by_section` | Public discovery |
| RPCs | `submit_arena_run`, `score_arena_run` | Arena run submission + grading |
| RPCs | `get_arena_run_insights`, `get_previous_best_for_profile` | Completion screen |
| RPCs | `get_arena_publication_state`, `validate_arena_quiz` | Editor pre-flight eligibility |
| RPCs | `set_arena_publication_status`, `set_arena_category` | Creator writes |
| RPCs | `admin_set_arena_open`, `admin_arena_overview`, `admin_arena_quizzes`, `admin_arena_quiz_detail`, `admin_arena_analytics` | Admin reads |
| RPCs | `admin_arena_quiz_publish|unpublish|hide|unhide|archive|restore|feature|unfeature` | Admin writes |

Effective Arena visibility (single WHERE used by every public RPC):
```sql
arena_publication_status = 'published'
AND arena_admin_status   = 'visible'
AND archived_at IS NULL
```

## Live state (verified 2026-11-01 against `yzjdaoelllemcvymsffp`)

| Check | Result | Notes |
|-------|--------|-------|
| Marker probe | ✅ APPLIED | All three marker objects exist |
| New columns present | ✅ | `arena_publication_status`, `arena_admin_status`, `arena_published_at`, `arena_featured_rank`, `arena_category`, `tags_tsv` |
| New tables present | ✅ | `platform_settings`, `arena_run_answers`, `arena_moderation_log` |
| All 9B functions present | ✅ | `get_arena_publication_state`, `set_arena_publication_status`, `validate_arena_quiz`, `submit_arena_run`, etc. |
| `featured_rank` dropped | ✅ | No longer on `quizzes` |
| `is_arena` dropped | ❌ **NOT dropped** | Column still exists: `nullable=NO default=false` |
| Public read policy | ⚠️ STALE | Still `((is_arena = true) AND (archived_at IS NULL))` — NOT the new 9B formula |
| `quizzes_is_arena_idx` | ⚠️ STALE | Old partial index still present |
| `admin_top_quizzes` | ⚠️ REFERENCES is_arena | Pre-9B function, still uses dropped column logic |
| `get_arena_publication_state` | ⚠️ REFERENCES is_arena | Reads `q.is_arena` (no-op today because column exists, but fragile) |
| `submit_arena_run` | ⚠️ REFERENCES is_arena | Reads `q.is_arena` in its body |
| Arena platform switch | ✅ ON | `platform_settings.arena_open = true` |
| Arena quizzes published | ⚠️ 1 | Distribution: 68 draft/visible, 1 published/visible |
| Arena runs recorded | ❌ 0 | `arena_run_answers` empty; `arena_moderation_log` empty |

## Known defects

**1. The `is_arena` column was never removed.** The migration line `ALTER TABLE ... DROP COLUMN IF EXISTS is_arena` did not take effect (or was never run against this DB). Everything references both the old column and the new status columns. This makes the effective-visibility formula ambiguous: the public read policy still uses `is_arena = true`, while public RPCs use the new 9B formula. They agree today because the only published quiz also happens to have `is_arena = true`, but they can diverge on any future write.

**2. `admin_top_quizzes` is orphaned.** It reads `is_arena` and predates 9B. It's not redefined by 9B, so it was never aligned to the new status columns.

**3. Arena is effectively unused.** Zero runs and zero moderation-log rows ever written. One published quiz exists (the Premier League launch quiz from `20261004000000`). The creator surface exists (`set_arena_publication_status`, `set_arena_category`) but nothing in `src/components` calls `set_arena_publication_status` today — publishing is admin-only via `admin_arena_quiz_publish`.

## How the app consumes it

All calls go through `src/lib/arena.ts`:
- `get_arena_quizzes()` — listing (`src/lib/arena.ts:233`)
- `get_arena_quiz_detail(id)` — single quiz (`src/lib/arena.ts:75`)
- `get_arena_questions(id)` — playable questions (`src/lib/arena.ts:84`)
- `submit_arena_run(run_id, quiz_id, answers)` — submission (`src/lib/arena.ts:319`)
- `get_arena_platform_state()` — open/closed (`src/lib/arena.ts:352`)
- `get_arena_quizzes_by_section(section, profile_id)` — sectioned home (`src/lib/arena.ts:378`)
- `search_arena_quizzes(query, filters, limit, offset)` — search (`src/lib/arena.ts:403`)
- `get_arena_run_insights(run_id)` — completion insights (`src/lib/arena.ts:440`)
- `get_previous_best_for_profile(quiz_id, profile_id, before_run_id)` — previous best (`src/lib/arena.ts:453`)
- `get_arena_publication_state(id)` — editor eligibility (`src/lib/arena.ts:480`)
- `validate_arena_quiz(id)` — client-mirrored pre-flight (`src/lib/arena.ts:494`)

Client-side mirror of validation: `validateArenaQuizLocal` in `src/lib/arena.ts:552`, tested in `src/lib/arena/arena-publication.test.ts`. Drift guard: `src/lib/arena/arena-validation-drift.test.ts`.

## Verification commands

```bash
# Read-only status (never mutates)
bun scripts/check-migrations.mjs

# Probe 9B objects directly (read-only)
bun .bwat/projects/.../scratch/probe-9b.mjs   # or re-run psql directly

# psql one-liners
psql $DATABASE_URL -At -c "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='quizzes' AND column_name LIKE 'arena%';"
psql $DATABASE_URL -At -c "SELECT relname FROM pg_class WHERE relname LIKE 'arena%' OR relname LIKE 'platform_settings';"
psql $DATABASE_URL -At -c "SELECT proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname LIKE 'get_arena%' OR proname LIKE 'set_arena%' OR proname LIKE 'validate_arena%' OR proname LIKE 'submit_arena_run' OR proname LIKE 'score_arena_run';"

# Check the stale policy
psql $DATABASE_URL -At -c "SELECT pg_get_expr(polqual, polrelid) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid WHERE p.polname='Arena quizzes are publicly readable';"
```

## Migration-runner caveats

`bun scripts/migrate.mjs` stops on the first pending migration. The pending queue (as of last check) includes:
- `20260822120000_phase_8e_ai_question_builder.sql`
- `20260926150000_phase_9d2_broadcast_transport.sql`
- `20261006000000_phase_9d2c_client_broadcast_optimization.sql`
- `20261010000000_phase_12_atomic_session_creation.sql`

9B itself is applied and will not be re-run. Do not re-apply the 9B file: it redefines `get_arena_quizzes()` with `CREATE OR REPLACE` after `DROP FUNCTION IF EXISTS` (repaired at line 191), but `DROP COLUMN IF EXISTS is_arena` / `featured_rank` behavior on an already-partially-applied DB is the open question above.

## Repairs pending

1. Drop `is_arena` and `featured_rank` fully (the migration intended this). Requires first fixing/removing every object that still references `is_arena`: the public read policy, `admin_top_quizzes`, `get_arena_publication_state`, `submit_arena_run`.
2. Rewrite the public read policy to the 9B effective formula:
   ```sql
   arena_publication_status = 'published'
   AND arena_admin_status   = 'visible'
   AND archived_at IS NULL
   ```
3. Drop `quizzes_is_arena_idx`.
4. Align `admin_top_quizzes` to the new columns.

Until those are done, treat Arena publication state as "applied but not clean": reads work, writes are untested, and the old `is_arena` column is a latent divergence risk.
