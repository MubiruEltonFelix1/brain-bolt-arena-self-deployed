# BrainBolt admin recovery · Phases 10B and 10C

## Live database

Project `yzjdaoelllemcvymsffp` recorded two migrations during recovery.

- `20261226230905_restore_ai_prep_permissions` restores AI prep permission routing and destination ownership checks.
- `20261226230912_admin_access_repair` binds permission checks to the signed-in caller and limits four detailed Health reports to the server role.

All 23 checks in [admin-readiness.sql](../scripts/audit/admin-readiness.sql) passed after the repairs. Anonymous callers cannot use the permission wrapper. Authenticated clients cannot invoke the arbitrary-user resolver or the four server reports directly.

The app changes require deployment. Afterwards verify Health metrics, Audit pagination and role-check retries as an admin. Confirm ordinary users cannot open Audit and test AI prep on an owned quiz.

## Migration history

101 of 104 files matched schema markers. Markers show current compatibility and cannot prove execution history. The live ledger contains only the two repairs. No historical SQL was replayed. Keep the partial ledger intact and avoid a bulk Supabase CLI push.

- The grant from `20260812154514` was superseded by a later revocation. Keep it revoked.
- `20261006000000` remains under review. Broadcast triggers and policy exist. Participants, answers, teams and sessions still use the Realtime publication as fallback. Verify multi-client play and reconnection before removing fallback coverage.
- `20261010000001` remains under review. The optional create_categorized_session function is absent. No current app caller was found. Review its contract before installing it.

The local atomic session creation and Arena reconciliation filenames now use versions 20261010000001 and 20261011000001 to resolve duplicate timestamps. The AI prep filename now matches its live version.

Run `node --test scripts/audit/migration-inventory.test.mjs` to check local coverage. With psql and DATABASE_URL configured, run `bun scripts/check-migrations.mjs` to probe the database. Review pending items manually even when the command exits nonzero.

## Recovery snapshot

| Migration | Marker result |
| --- | --- |
| `20260616133205_349cfb2b-f443-4ccf-a540-fda47f2bd793.sql` | matched |
| `20260616133217_1983c462-9eff-42f6-a24c-a7ed95420491.sql` | matched |
| `20260617071325_9ad4f034-ca23-409b-a0d7-d0b18967afcd.sql` | matched |
| `20260618084857_05d788f9-7d99-4c13-9f0b-075c0641e56e.sql` | matched |
| `20260618091140_447bbbe6-267a-4a27-a400-c1108ce4e9b3.sql` | matched |
| `20260619203013_28ec30ed-f4cd-4f21-9aca-f1f18cdd7a82.sql` | matched |
| `20260619203510_eef5bce1-385d-400b-b280-2a820624b32a.sql` | matched |
| `20260619203734_950e0edd-937d-4a1e-913e-d5e9028b347c.sql` | matched |
| `20260620134533_619582e5-bead-4e30-9bfd-18ab33a04403.sql` | matched |
| `20260701080655_78dbe8a7-8172-4093-9cb1-779e47f499c4.sql` | matched |
| `20260702065946_6aa4fc9b-7e40-40d1-b9aa-790ea6293824.sql` | matched |
| `20260705140001_e175c25d-a848-42a6-85ce-562c150af465.sql` | matched |
| `20260706052338_d9b272ac-b1a0-4915-9132-aa53f5512cc8.sql` | matched |
| `20260710144931_8a0ffaaa-9cb8-4be9-a003-cbf09eac74a5.sql` | matched |
| `20260711170815_b5cedefd-e34e-4ed5-8630-99548277fc77.sql` | matched |
| `20260711191622_3d9acc14-fb8a-45ca-abb3-ac65c80ac611.sql` | matched |
| `20260711192108_a890fb62-2e54-4e27-a6d2-8aacd70142d8.sql` | matched |
| `20260711192436_4cfa9289-e1cd-44b0-a744-c5b0104ad6f7.sql` | matched |
| `20260712000930_947ff1a5-a3af-4e02-a04b-0210f492e762.sql` | matched |
| `20260713073617_b76c7757-4253-44ba-95d6-f1837e6983f9.sql` | matched |
| `20260717123221_4abecd53-b56d-4971-9ad9-2c1a2c9dd6f5.sql` | matched |
| `20260717132937_310af4c8-ce63-4880-8ef2-0b75dcd94332.sql` | matched |
| `20260717231622_092cc9cc-7ef3-443d-a8bb-a63b25d507ad.sql` | matched |
| `20260718000327_470639c2-421a-4385-afd1-7c0b3abad4d3.sql` | matched |
| `20260719074454_1e2dac64-043c-4dc1-b67f-3030bdf8da01.sql` | matched |
| `20260721062436_83390109-801c-4898-914b-e4ab89dd5622.sql` | matched |
| `20260722065824_3498ca47-9758-4c3d-8c7c-b369a2e5d24d.sql` | matched |
| `20260723061840_db66b11d-6690-4138-a182-34cf2c7f67f4.sql` | matched |
| `20260724054750_c26f061d-2cff-444a-a088-72899710ae75.sql` | matched |
| `20260725055144_e5318870-7452-42f3-a4ca-6e5aa6361984.sql` | matched |
| `20260726074837_486021a1-2643-4d6a-bace-131af70da4b3.sql` | matched |
| `20260728075045_6aa58530-c3f0-4e16-b42c-609331385d08.sql` | matched |
| `20260731050859_f0d1db9e-aac2-4374-8915-a35ade9e5661.sql` | matched |
| `20260801001013_6ad49913-7581-4876-b195-0270aaf5ec19.sql` | matched |
| `20260803053004_70fe8b5d-77ad-439e-b2c3-116915c1599a.sql` | matched |
| `20260804061631_5e70d437-a10f-46dc-bac7-d6b6764325a8.sql` | matched |
| `20260804063722_d9ca50ca-6978-4543-8846-1717ad8cf7d7.sql` | matched |
| `20260805054014_05c6b7d6-00ee-4d06-86a6-de2cd2ece634.sql` | matched |
| `20260805055746_783cfc6f-d791-4c24-877e-0fb6372ee0ca.sql` | matched |
| `20260806054006_29e59c2b-898f-4c37-aa90-fe4a90c2f3de.sql` | matched |
| `20260807070037_bf982bb8-b6ca-4104-a5cf-678249dbcc2b.sql` | matched |
| `20260808062957_937c1550-67a4-4f23-a3da-fd5540e23753.sql` | matched |
| `20260808063348_ff6ee7c2-a1cb-4d2c-a1d8-e70f4f1ee8f0.sql` | matched |
| `20260808063412_bbb901a5-2bc4-4a27-b28c-e4f91f427076.sql` | matched |
| `20260810193537_f38379d7-afb4-4c0e-bfc4-06693f6e665a.sql` | matched |
| `20260812153611_1a313580-b6e4-449d-9704-67614c75459e.sql` | matched |
| `20260812153755_ff44b989-74a4-4dd8-82a9-22d470177d06.sql` | matched |
| `20260812154432_d2b3420b-1786-4295-9eeb-727cf903b7f8.sql` | matched |
| `20260812154453_c7029788-5833-4f10-b62f-a85766ea5798.sql` | matched |
| `20260812154514_64d7f7c8-86cc-4308-8c7d-d6421ac9aebc.sql` | superseded |
| `20260812154527_5af190a4-7214-402c-a475-aaf83538fd8e.sql` | matched |
| `20260814143826_24668753-686e-49cb-b007-4829713bd3ac.sql` | matched |
| `20260815084838_fc767187-cb07-413b-8d73-e4d418de99a3.sql` | matched |
| `20260815085505_b67e4814-0275-48ee-bb38-5e114f3f6a1b.sql` | matched |
| `20260815135413_261d048d-ebd6-43af-8491-c165654982ca.sql` | matched |
| `20260816120000_43048aa5-07b8-466b-9e73-487a0e56280c.sql` | matched |
| `20260816124500_phase_7l_authorization_completion.sql` | matched |
| `20260816130000_phase_7l_retire_sync_triggers.sql` | matched |
| `20260816131500_phase_7l_retire_owner_id_columns.sql` | matched |
| `20260817060000_3f7c9d21-8e4b-4a5c-9d3e-2b1a0f6c8d4e.sql` | matched |
| `20260817120000_admin_statistics_timeseries.sql` | matched |
| `20260817130000_admin_statistics_insights.sql` | matched |
| `20260818090000_phase_8d_mcp_league_reads.sql` | matched |
| `20260820090000_phase_8e_geo_region_grading.sql` | matched |
| `20260821090000_question_playable_flag.sql` | matched |
| `20260822120000_phase_8e_ai_question_builder.sql` | matched |
| `20260823090000_phase_21_hosted_session_expiration.sql` | matched |
| `20260823120000_phase_9b_arena_publication_platform.sql` | matched |
| `20260926120000_phase_9d2_rls_read_split.sql` | matched |
| `20260926130000_phase_9d2_rpc_batching.sql` | matched |
| `20260926140000_phase_9d2_scheduler.sql` | matched |
| `20260926150000_phase_9d2_broadcast_transport.sql` | matched |
| `20260926160000_phase_9d2_scheduler_same_tick_advance.sql` | matched |
| `20260926170000_phase_9d2_transitional_fallback.sql` | matched |
| `20260927090000_phase_9e_claim_token_pgcrypto.sql` | matched |
| `20260928000000_phase_10_email_communications.sql` | matched |
| `20260929000000_admin_system_health.sql` | matched |
| `20261001120000_phase_10_ai_quiz_prep.sql` | matched |
| `20261002000000_phase_10_ai_quiz_prep_topic_support.sql` | matched |
| `20261003000000_phase_11_featured_quiz_catalogue.sql` | matched |
| `20261004000000_phase_11_premier_league_quiz.sql` | matched |
| `20261005000000_fix_admin_platform_stats.sql` | matched |
| `20261006000000_phase_9d2c_client_broadcast_optimization.sql` | review |
| `20261007000000_phase_12_quiz_sections.sql` | matched |
| `20261008000000_phase_12_session_snapshot.sql` | matched |
| `20261009000000_phase_12_competition_rpc_snapshot.sql` | matched |
| `20261010000000_open_hosting_setting.sql` | matched |
| `20261010000001_phase_12_atomic_session_creation.sql` | review |
| `20261011000000_lobby_reactions.sql` | matched |
| `20261011000001_phase_9b_arena_is_arena_reconciliation.sql` | matched |
| `20261012000000_confidence_level_settings.sql` | matched |
| `20261220000000_confidence_game_engine.sql` | matched |
| `20261220010000_confidence_additive_scoring.sql` | matched |
| `20261221090000_league_foundation.sql` | matched |
| `20261221090100_league_registration_rpcs.sql` | matched |
| `20261221090200_league_official_standings.sql` | matched |
| `20261221090300_league_matchday.sql` | matched |
| `20261222090000_question_shares.sql` | matched |
| `20261223090000_arena_review_and_starter_quizzes.sql` | matched |
| `20261223100000_fix_arena_sections.sql` | matched |
| `20261224090000_arena_play_tracking.sql` | matched |
| `20261225000000_arena_search.sql` | matched |
| `20261226230905_restore_ai_prep_permissions.sql` | matched |
| `20261226230912_admin_access_repair.sql` | matched |
