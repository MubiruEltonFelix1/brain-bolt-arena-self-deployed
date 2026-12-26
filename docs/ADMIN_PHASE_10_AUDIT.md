# BrainBolt admin audit · Phase 10

This pre-repair snapshot is preserved for comparison. See the [recovery report](ADMIN_PHASE_10_RECOVERY.md) for current results.

Reviewed main at `97eb45e` against connected Supabase project `brainboltarena` (`yzjdaoelllemcvymsffp`). Deployment identity still needs confirmation. The project matches the live reference in the Arena docs, but `supabase/config.toml` names `gmtddgaupquditwokmuh`. Check the deployed VITE_SUPABASE_URL, server URL and CLI target before any changes.

## Findings in priority order

1. **Missing authorization function.** The connected catalog lacks `public.can(text,uuid)`. The authenticated calls in `src/lib/api/ai.functions.ts` at lines 63, 122, 182 and 650 pass only p_action and p_resource. The three-argument resolver requires p_principal and is correctly restricted to the service role. This blocks AI stats, usage, the AI switch, Health and topic generation/regeneration on this schema. The admin handlers discard the RPC error and can report access denied instead. Preserve the denial but log the technical failure separately.
2. **Health can report false zeros even after authorization is restored.** The overview calls through the service client without the user's JWT. Its SQL filters on is_admin(), which uses auth.uid(). It also returns a table, but the handler reads fields on the array. Use the authenticated request client and maybeSingle(), report missing rows explicitly and retain legitimate zero counts. In an isolated fixture one session returned 1 for the admin and no row with no identity. Review the four detail functions' grants and enforce an admin check in each before exposing them directly to signed-in clients. Their definitions lack the overview's explicit admin check.
3. **Preparation permissions differ from main.** The connected three-argument resolver still matches ai.% before the prep actions. The fix in `20261226230905_restore_ai_prep_permissions.sql` is absent from that definition. It does not create the missing two-argument wrapper. These are separate repairs.
4. **Audit is unfinished.** The route explicitly renders PlaceholderSection for audit. The audit_logs table exists. Implement an admin-only, paginated, redacted read endpoint before building the UI. Do not grant general client access to raw logs.
5. **Admin navigation can hide a role lookup failure.** useHostStatus ignores the user_roles query error and substitutes an empty role list. The route can redirect a legitimate admin. Show an access-check error with retry while keeping protected content closed.

## Coverage

| Area | Evidence and remaining checks |
|---|---|
| Overview | Stats, timeseries and live reads executed locally. Check direct sessions and answers counts against a signed-in admin under RLS. |
| Users and hosting | List users, requests and host stats ran locally. The one-argument approval and extended approval both exist. No permissions were changed. |
| Live sessions | Read ran locally. Sessions, participants, teams and answers are included in the realtime publication. Delivery was not tested. |
| Analytics | All six chart reads ran locally. Check populated results and individual error states. |
| Email | is_admin and campaign, recipient, subscription and suppression tables exist. Service role has read grants. No email sent or provider tested. |
| AI | Missing can wrapper. Usage log exists. Model credentials and generation were not tested. |
| Health | All five SQL reads ran with a simulated admin. Both application integration issues above must be fixed. |
| Featured quizzes | Listing, detail and metadata reads ran. No moderation changes attempted. |
| Arena stats | Aggregation ran. JSON includes daily, quizzes and hard_questions. Verify totals with populated fixtures. |
| Audit | Placeholder confirmed by route inspection. |

## Verification and repair sequence

- Live checks used schema metadata only. No production data, settings or migrations were changed. The connected database has 42 admin-prefixed function signatures. The companion [read-only SQL check](../scripts/audit/admin-readiness.sql) found 22 of 23 selected signature/grant pairs present. It tests the intended authenticated caller for Health overview. It does not check function bodies.
- Separately, 22 read functions from that catalog executed locally in PGlite with reconstructed table columns, enums, an auth stub and no live rows. This checks SQL compatibility, not browser access, real data, provider configuration or full policies. No signed-in production page was exercised.
- In staging, restore just the authenticated wrapper from lines 60–71 of `20260812154432_d2b3420b-1786-4295-9eeb-727cf903b7f8.sql` in a new targeted migration. Derive identity from auth.uid(), revoke public and anonymous execution, keep the principal-taking resolver service-only. Do not replay the entire historical file. Local reproduction returned SQLSTATE 42883 before restoration. The wrapper then allowed a simulated admin and denied a regular user for both admin actions. Test actual authenticated and anonymous roles in staging.
- Compare the deployed resolver against the prep patch, preserve any newer rules, and verify owner, non-owner, disabled hosting and cross-quiz publication cases. Fix Health and the role error state. Compare a known nonzero session count against the UI.
- Migration history is absent on this project. The API returned an empty list and supabase_migrations.schema_migrations was absent. This does not mean the schema is empty. There are 103 SQL files with 101 distinct versions. The 20261010000000 pair covers open hosting and atomic session creation. Hosting functions exist but create_categorized_session is absent. Current source references that name only in parity tests. The 20261011000000 pair covers lobby reactions and Arena reconciliation. Both send_lobby_reaction and get_arena_publication_state exist. Object presence alone cannot certify complete application.
- Before baseline repair, compare histories across environments and take a schema snapshot. Resolve duplicate versions in a coordinated migration plan, verify on a disposable staging database and record only proven equivalents. Avoid blindly replaying files or marking all applied. Re-run the companion check and signed-in smoke tests for each section, including a non-admin denial. Keep a restore point and previous function definitions for rollback.
