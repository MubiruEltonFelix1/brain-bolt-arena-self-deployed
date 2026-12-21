# Brain Bolt — Deferred Work Register (post-MVP)

Recorded at MVP freeze. None of these are launch blockers; none are implemented in this phase.

## Architecture
- Principal abstraction (unified user/guest/org identity) and `owner_principal_id`.
- Competition/Session constitutional cleanup — one lifecycle owner, session as execution detail.
- Canonical `can(...)` authorization helper replacing scattered `is_authorized_host()` / `has_active_host_authorization()` checks.
- Unified table GRANT + policy conventions applied in one sweep.
- Align host capability model: `host` role currently grants UI access, while write policies require `admin` or an active host authorization. Should collapse into one predicate.

## UI/UX
- Deeper mobile navigation strategy (persistent bottom bar / route-aware nav).
- Richer Arena thumbnails and cover art pipeline.
- Advanced discovery: filters, categories, sorting, recommendations.
- Creator pages and public quiz profiles.
- Seasonal / themed visual systems for leagues and events.

## Platform
- Organizations and team accounts.
- Advanced Leagues: team leagues and rosters, divisions, fixtures/brackets, playoffs, awards.
  Individual leagues (registration, league codes, matchdays, official standings, season end)
  shipped in migrations `20261221090000`–`20261221090300`.

## Leagues (follow-ups to the individual-league release)
- Drop the legacy `league_standings` table and `finalize_league` RPC. Nothing reads or calls
  them any more (the host screen stopped calling `finalize_league`); snapshot the table first.
- Cancelled matchdays leave their lobby session in place (players in that lobby stay stuck until
  they leave). Close or delete the lobby session when a matchday is cancelled.
- A game that finishes after the host ends the season still counts, because standings read every
  completed league competition. Decide whether to freeze standings at the end time.
- Regenerate `src/integrations/supabase/types.ts`; league RPCs are called through the typed seam
  in `src/lib/leagues/api.ts` until then.
- MCP `LEAGUE_VISIBILITIES` (`mcp/src/league.ts`) includes `unlisted`, which the
  `league_visibility` enum does not have.
- One profile can take several seats in a session under different nicknames, so it can collect
  several results for one game. Pre-existing; matters more now that results earn league points.
- Matchdays reuse `prepare_competition_session_internal`, which plays flat quizzes in position
  order instead of the dashboard's seeded shuffle.
- No local database or pgTAP: SQL behaviour is verified by `scripts/league-rehearsal.sql`
  (rollback-only, against the live project) and the MCP fake.
- Marketplace, sponsorships, creator monetization.
- Public APIs and webhooks.
- AI integration (question generation, adaptive difficulty).
- Brain Bolt Labs / experimental modes.

## Scale
- Autonomous scheduler sharding and multi-worker ticks.
- Tick-action logging and observability (structured run history, alerting).
- Analytics infrastructure and event pipeline.
- Large-scale realtime optimization (fan-out, presence, payload trimming).
- Cleanup job for abandoned lobby sessions (cosmetic today, hygiene at scale).
