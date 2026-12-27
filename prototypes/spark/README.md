Run npm ci and npm run build to create the self-contained Spark.html viewer. Open the viewer in a WebGL 2 browser. Append #export to the URL to download the animated Spark.glb. Land is a one-shot clip. The four other clips loop.

Phase 11B adds Bolt-Island.html to the same build. Open it in a WebGL 2 browser. All assets are embedded locally. The Night button switches sky and key lighting. Drag to rotate Spark and tilt the view. Use the mouse wheel or pinch to zoom. Pause freezes character and environment motion. Auto rotation is a separate toggle. The island is a standalone visual prototype with no player data or networking. The GLB export includes Spark only.

Phase 11C adds Bolt-Crew.html, the standalone character studio. Run npm ci and npm run build, then open Bolt-Crew.html in a browser with WebGL 2. Use the named portraits to switch characters, the rainbow swatch to restore the default color, and Reset to remove gear and recoloring. Save character stores the current selection in browser local storage when available. A browser may isolate storage for local files. No account or lobby writes are performed. The eight characters share an articulated base with separately modeled features. The export shortcut remains specific to Spark and is disabled in the studio.

## Phase 11D
The React join route and host wall use the same crew codes as this studio. The production app needs only its root dependencies. The host loads stage.js on demand and keeps the QR, PIN, player labels and paging in HTML. The player uses WebP renders for the picker, reactions and scoreboard. A choice is fixed for the current seat after joining.

Codes use crew1- followed by the zero-based character, color and gear digits. Preserve the ordering when editing the studio. Rebuild portraits from this directory with CHROMIUM_PATH set to a local Chromium executable and run `node portraits.mjs` after installing both root and studio dependencies.

For the offline simulation run `npm run build` then `node prototypes/spark/build-demo.cjs` from the repository root after installing studio dependencies. Open Bolt-Lobby.html for the combined demo. To test separate views, serve that file locally and open #host and #player in two tabs in the same browser profile. The demo uses BroadcastChannel and local storage. It does not access Supabase. The production routes use the existing join_session RPC, private game:join broadcasts and participant reads.

## Phase 11E
The host reuses a pool of up to 16 articulated models. Each group reuses shared geometry buffers for repeated parts. If you increase playerCapacity above 16, update the capacity in stage.js and run the batching test. The stage adjusts resolution on sustained slow frames. It stops drawing when out of view. The Latest button pauses rotation on the last roster group. The local demo supports 4, 16, 50, 100 or 250 simulated players. No network load is simulated.

Run `node --test prototypes/spark/batches.test.mjs` from the repository root for a deterministic check across 192 character combinations.

### Phase 11F

Choose **Preview countdown & podium** in the lobby demo. The demo skips gameplay and uses sample scores. Switch between host and player views, replay the countdown or simulate a tie for first. The game itself uses the existing four-second first question intro and shows the podium only at the end.
