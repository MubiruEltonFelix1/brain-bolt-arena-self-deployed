# Live 3.7 event operations

## Release sequence

Test the migration ending in `event_operations.sql` on a disposable copy first. Review the existing broadcast trigger, host permissions, private channel policies and grader versions. Deploy compatible clients before enabling batching for a new event. Refresh old clients. An older player bundle cannot consume the new batch messages. Rooms already in flight have no score baseline until the next question. The migration does not apply the separate Live 3.6 answer clock migration.

## Operating a game

* In Host, choose a quiz, expand **Check game readiness**, enter the expected audience and run checks. These are advisory. HEAD requests may be refused even when a media file works. The realtime probe checks connectivity, not the eventual room's subscription permissions.
* Pair a phone in the lobby. Check Admin → Live sessions → **Display health** for the host's last report. Counts reflect registered seats. Latency is a sample from each display's preceding heartbeat. The p95 compares reporting displays. Browser issue counts accumulate for that page lifetime.
* At 100 seats a connected display requests one batch per second. A four-second gap in reports returns new submissions to individual broadcasts. The threshold controls traffic, not admission. The existing roster splits large groups into pages and uses lightweight characters. Refresh or use Recover after a network outage.
* Open the life ring on the host display or remote for **Game recovery**. Freeze pauses play. Reopen allows remaining submissions after a reveal, so use it only when showing the answer is acceptable. Restart and Void erase the current answers. Void also skips ahead. Recalculate uses the recorded points and starting scores. It does not regrade changed questions. Export saves standings as CSV. Transfer changes the owner of an independent game, including the report. The new host resumes through Host history. Each command requires confirmation.

## Repeatable checks

From the repository root, run the isolated database fixture with Node and PGlite. It uses the repository broadcast trigger and skip routine with mock authentication, permission, pause and transport functions.

```sh
npm install --prefix /tmp/bolt-event-check @electric-sql/pglite@0.6.4
PGLITE_MODULE=/tmp/bolt-event-check/node_modules/@electric-sql/pglite/dist/index.js node scripts/check-event-ops.mjs
```

For network trials configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY in the ignored .env.staging file. Use a disposable project with an empty lobby and a quiz title beginning with [LOAD]. Include one of each of the ten question types and allow at least 20 seconds each. Keep automatic advancement off. Replace the example hostname and PIN.

```sh
bun scripts/load-test.mjs --staging example.supabase.co --code 123456 --players 30 --burst 30 --questions 10 --dry-run
bun scripts/load-test.mjs --staging example.supabase.co --code 123456 --players 30 --burst 30 --questions 10
```

Wait for the start prompt. Let the script collect each reveal before manually advancing. Keep the lobby disposable even after cleanup because an interrupted join may leave seats behind.

1. Repeat three times at each of 30, 60, 100, 200, 500 and 1,000 seats, starting each run in a fresh lobby. Compare staggered arrivals with a burst equal to the audience. Repeat in confidence mode. Stop increasing load on failed checks.
2. Run two simultaneous rooms with separate PINs and processes. Repeat with a 60-minute deck. Check socket limits and infrastructure spend between runs.
3. In a separate rehearsal, use real phones to send reactions, switch networks and reconnect during an answer. Disconnect the display for ten seconds. Verify score recovery, roster accuracy, remote pairing, all controls, leaderboard ties and final CSV. Leave a revealed round idle to confirm it never advances on its own.
4. Save each JSON summary with the build and project configuration. Require all joins and submissions, p95 joins below 3 seconds, p95 answers below 1 second, full delivery, start spread under 750 ms and reveal spread under 3 seconds. Compare the server report to the host and player podium. Only claim a tested capacity after repeatable network and device checks.
