#!/usr/bin/env bun
// scripts/load-test.mjs — concurrent-player capacity test against a disposable STAGING
// Supabase project, using the exact same RPCs and realtime channels the app
// uses (join_session → broadcast game:answer_row → submit_answer).
//
// Usage:
//   bun scripts/load-test.mjs --staging <hostname> --code <GAME_CODE> [--players 100] [--burst 25] [--questions 5] [--dry-run]
//
// How it works:
//   1. JOIN    — N fake players join your session in waves (session must be
//                in the LOBBY). Reports join latency.
//   3. START   — the script waits (max 120s) for YOU to press START on the
//                host screen so question 1 goes live.
//   2. CHANNELS— each fake player opens its own realtime channel (one
//                websocket per player, like a real phone).
//   4. ANSWER  — all players submit an answer to the current question with
//                realistic response times. Reports RPC latency.
//   5. DELIVERY— the script measures how many participants-update events each
//                channel actually received, and how fast the reveal lands.
//   6. CLEANUP — every bot participant/answer/secret is deleted via the
//                service role. Your session and real players are untouched.
//
// Env (read from .env.staging): SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY,
// SUPABASE_SERVICE_ROLE_KEY. Never printed.
//
// IMPORTANT: run this against a SCRATCH quiz (not the quiz you'll launch
// with). The bots appear in the lobby/leaderboard while the test runs.

import { createClient } from "@supabase/supabase-js";
import { join } from "node:path";
import { ROOT, loadEnv } from "./migration-markers.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const CODE = arg("code", "");
const PLAYERS = Number(arg("players", "100"));
const BURST = Number(arg("burst", "25"));
const QUESTIONS = Number(arg("questions", "1"));
const DRY_RUN = process.argv.includes("--dry-run");

if (!CODE || process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(
    "Usage: bun scripts/load-test.mjs --staging <hostname> --code <GAME_CODE> [--players 100] [--burst 25] [--questions 5] [--dry-run]\n" +
      "  Spawns N fake players against a live session (lobby state) and measures\n" +
      "  join latency, answer latency, and realtime event delivery across multiple\n" +
      "  questions. Requires the session to be in the LOBBY; you press START when the\n" +
      "  script says so.\n" +
      "  --questions N  answer N questions in sequence (default 1)\n" +
      "  --dry-run  validate the session + env without spawning anything.\n",
  );
  process.exit(0);
}
if (!Number.isFinite(PLAYERS) || PLAYERS < 1 || !Number.isFinite(BURST) || BURST < 1 || !Number.isFinite(QUESTIONS) || QUESTIONS < 1) {
  console.error("--players and --burst must be positive numbers.");
  process.exit(2);
}

// --- env --------------------------------------------------------------------
const vars = { ...loadEnv(join(ROOT, ".env.staging")), ...Object.fromEntries(Object.entries(process.env).filter(([key])=>key.startsWith("STAGING_")).map(([key,v])=>[key.slice(8),v])) };
const URL = vars.SUPABASE_URL || "";
const ANON = vars.SUPABASE_PUBLISHABLE_KEY || "";
const SERVICE = vars.SUPABASE_SERVICE_ROLE_KEY || "";
if (!URL || !ANON || !SERVICE) {
  console.error("Missing SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SERVICE_ROLE_KEY in .env.staging");
  process.exit(2);
}
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$|^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(URL)||URL.includes("yzjdaoelllemcvymsffp")||arg("staging","")!==new globalThis.URL(URL).host) throw Error("Specify --staging <exact staging host>. Production is excluded.")
if(![PLAYERS,BURST,QUESTIONS].every(n=>Number.isSafeInteger(n)&&n>0)||PLAYERS>1000||BURST>1000) throw Error("Use 1–1000 players per test")
const api = createClient(URL, ANON, { auth: { persistSession: false } });
const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))] ?? 0;
const fmt = (ms) => `${ms.toFixed(0)}ms`;

// --- helpers ----------------------------------------------------------------
async function withTimeout(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function runBurst(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = await fn(items[i], i);
      } catch (e) {
        results[i] = { error: e instanceof Error ? e.message : String(e) };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

function summarize(times) {
  if (!times.length) return { ok: 0, avg: 0, p50: 0, p95: 0, max: 0 };
  const sorted = [...times].sort((a, b) => a - b);
  return {
    ok: times.length,
    avg: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    max: sorted[sorted.length - 1],
  };
}

// --- phase 0: validate the session -------------------------------------------
console.log(`\n=== BrainBolt load test — ${PLAYERS} players, burst ${BURST}, code ${CODE} ===\n`);
let sess = null; // module-level so the SIGINT handler can guard on it
const players = [];
process.on("SIGINT", async () => {
  console.log("\nInterrupted — cleaning up before exit...");
  if (sess && players.length) await cleanup(players, sess.id);
  else console.log("  (no bots joined yet — nothing to clean)");
  process.exit(130);
});

const { data: sessRow, error: sessErr } = await api
  .from("sessions")
  .select("id,status,current_question_index,current_question_revealed,question_order,game_mode,live_controls,quiz:quizzes(title,time_per_question)")
  .eq("code", CODE)
  .maybeSingle();

if (sessErr || !sessRow) {
  console.error(`Session "${CODE}" not found. Start a scratch session and keep it in the LOBBY.`);
  process.exit(2);
}
sess = sessRow;
console.log(`Session: ${sess.quiz?.title ?? "?"} (${sess.id}) — status: ${sess.status}`);
if (sess.status !== "lobby") {
  console.error("Session must be in the LOBBY. Reset it (or start a new scratch session) and re-run.");
  process.exit(2);
}
const empty=await admin.from("participants").select("id",{count:"exact",head:true}).eq("session_id",sess.id)
if(empty.error||empty.count!==0||!sess.quiz?.title?.startsWith("[LOAD]")) throw Error("Use an empty [LOAD] staging lobby")
if (DRY_RUN) {
  console.log("Dry run OK: session reachable, env present. Nothing spawned.");
  process.exit(0);
}

// --- phase 1: joins ----------------------------------------------------------
console.log(`\n[1/5] Joining ${PLAYERS} players in bursts of ${BURST}...`);
const nicknames = Array.from({ length: PLAYERS }, (_, i) => `Bot-${String(i + 1).padStart(3, "0")}`);
const joinTimes = [];
const joinWallStart = performance.now();
const joinResults = await runBurst(nicknames, BURST, async (nick) => {
  const t0 = performance.now();
  const { data, error } = await withTimeout(
    api.rpc("join_session", { p_code: CODE, p_nickname: nick }),
    15000,
    "join_session",
  );
  joinTimes.push(performance.now() - t0);
  if (error) throw new Error(`${nick}: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.participant_id || !row?.secret_token) throw new Error(`${nick}: bad join response`);
  return { nickname: nick, id: row.participant_id, token: row.secret_token };
});
for (const r of joinResults) {
  if (r.error) console.error(`  ✗ join failed: ${r.error}`);
  else players.push(r);
}
const joinSum = summarize(joinTimes);
console.log(`Joined ${players.length}/${PLAYERS} (burst wall time ${fmt(performance.now() - joinWallStart)}).`);
console.log(`  join RPC latency — avg ${fmt(joinSum.avg)} · p50 ${fmt(joinSum.p50)} · p95 ${fmt(joinSum.p95)} · max ${fmt(joinSum.max)}`);
if (players.length < PLAYERS) {
  console.warn(`  ⚠ ${PLAYERS - players.length} joins failed — continuing with ${players.length}.`);
}

// --- phase 3: realtime channels (one websocket per fake player) ---------------
console.log(`\n[2/5] Opening ${players.length} realtime channels (one socket per player)...`);
const channels = await runBurst(players, BURST, async (p) => {
  const client = createClient(URL, ANON, { auth: { persistSession: false } });
  let count = 0;
  const reveals=new Map();const starts=new Map();const batches=new Set();
  const t0 = performance.now();
  const ch = client
    // Phase 9D.2 P0-A: one `game:answer_row` broadcast per accepted answer
    // (authoritative, unconditional) on the private session topic — replaces the
    // participants WAL row this harness used to count.
    .channel(`session:${sess.id}`, { config: { private: true } })
    .on(
      "broadcast",
      { event: "game:answer_row" },
      () => { count += 1; },
    )
    .on("broadcast",{event:"game:batch"},({payload})=>{for(const item of payload.rows??[]){const k=payload.q+":"+item[0];if(item[4]&&!batches.has(k)){batches.add(k);count++}}})
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "sessions", filter: `id=eq.${sess.id}` },
      (payload) => { const row=payload.new;if(row?.status!=="active")return;const map=row.current_question_revealed?reveals:starts;if(!map.has(row.current_question_index))map.set(row.current_question_index,performance.now()); },
    );
  await withTimeout(
    new Promise((res, rej) => ch.subscribe((s) => (s === "SUBSCRIBED" ? res() : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? rej(new Error(s)) : undefined))),
    15000,
    "subscribe",
  );
  return { client, channel: ch, connectedMs: performance.now() - t0, count: () => count, revealAt: i=>reveals.get(i),startAt:i=>starts.get(i) };
});
const liveChannels = channels.filter((c) => !c?.error);
if (!liveChannels.length) {
  console.error("No realtime channels subscribed. Aborting + cleanup.");
  await cleanup(players, sess.id);
  process.exit(1);
}
console.log(`  ${liveChannels.length}/${players.length} channels subscribed (avg ${fmt(channels.reduce((a, c) => a + (c?.connectedMs ?? 0), 0) / channels.length)} to connect)`);

// --- phase 2: wait for host to press start -----------------------------------
console.log(`\n[3/5] ▶ Press START on the host screen now (question 1 goes live).`);
console.log("       Waiting for session status → active (max 120s)...");
const deadline = Date.now() + 120_000;
let currentQ = null;
while (Date.now() < deadline) {
  const { data: s } = await api
    .from("sessions")
    .select("status,current_question_index,current_question_revealed,question_order")
    .eq("id", sess.id)
    .maybeSingle();
  if (s?.status === "active" && s.current_question_index >= 0) {
    const { data: qs } = await api.rpc("get_session_questions", { p_session_id: sess.id });
    const rows = Array.isArray(qs) ? qs : [];
    const order = Array.isArray(s.question_order) && s.question_order.length
      ? s.question_order
      : rows.slice().sort((a, b) => a.q_position - b.q_position).map((r) => r.q_id);
    const qid = order[s.current_question_index];
    const q = rows.find((r) => r.q_id === qid);
    if (q) {
      sess.current_question_index=s.current_question_index; sess.question_order=order;
      currentQ = {
        id: qid,
        type: q.q_question_type ?? "mcq",
        options: Array.isArray(q.q_options) ? q.q_options : [],
        min: q.q_number_min,
        max: q.q_number_max,
        timeLimit: q.q_time_limit_sec ?? sess.quiz?.time_per_question ?? 20,
      };
      if (s.current_question_revealed) {
        console.error("Question 1 is already revealed — advance to the next question (or reset the session) and re-run.");
        await cleanup(players, sess.id);
        process.exit(2);
      }
      break;
    }
  }
  await sleep(2000);
}
if (!currentQ) {
  console.error("Timed out waiting for the host to start. Cleanup will still run.");
  await cleanup(players, sess.id);
  process.exit(1);
}
console.log(`Question live: type=${currentQ.type} · ${currentQ.options.length} options · ${currentQ.timeLimit}s limit`);

// --- phases 4 & 5: answer QUESTIONS questions in sequence ----------------
function answerPayload(p, i) {
  const resp = 1500 + Math.round(Math.random() * 6500);
  const q = currentQ;
  switch (q.type) {
    case "number":
      return { p_participant_id: p.id, p_secret_token: p.token, p_question_id: q.id, p_value: (q.min ?? 0) + Math.random() * ((q.max ?? 100) - (q.min ?? 0)), p_response_ms: resp };
    case "map_pin":
      return { p_participant_id: p.id, p_secret_token: p.token, p_question_id: q.id, p_lat: (Math.random() - 0.5) * 100, p_lng: (Math.random() - 0.5) * 340, p_response_ms: resp };
    case "type":
    case "feedback":
      return { p_participant_id: p.id, p_secret_token: p.token, p_question_id: q.id, p_text: `load test ${i}`, p_response_ms: resp };
    case "ordering":
      return { p_participant_id: p.id, p_secret_token: p.token, p_question_id: q.id, p_order: shuffle(q.options.map((_, i2) => i2)), p_response_ms: resp };
    default: // mcq, true_false, audio, image_reveal
      return { p_participant_id: p.id, p_secret_token: p.token, p_question_id: q.id, p_selected_index: Math.floor(Math.random() * Math.max(1, q.options.length)), p_response_ms: resp };
  }
}
function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function answerRpcSuffix(type) {
  switch (type) {
    case "number": return "number_answer";
    case "map_pin": return "geo_answer";
    case "type":
    case "feedback": return "text_answer";
    case "ordering": return "ordering_answer";
    default: return "answer";
  }
}

const channelLastCount = liveChannels.map(() => 0);
const allAnswerTimes = [];
let allAnswerErrors = 0;
const allEventDeltas = [];
const allRevealLatencies = [];
const startSpread=[];const coverage=new Set(); let delivered=0;

let qIndex = sess.current_question_index;

for (let round = 1; round <= QUESTIONS; round++) {
  if (round > 1) {
    // Wait for the host to advance to the next question.
    process.stdout.write(`  Round ${round}/${QUESTIONS}: waiting for host to advance...`);
    const advanceDeadline = Date.now() + 120_000;
    let advanced = false;
    while (Date.now() < advanceDeadline && !advanced) {
      const { data: s } = await api
        .from("sessions")
        .select("status,current_question_index")
        .eq("id", sess.id)
        .maybeSingle();
      if (s?.current_question_index != null && s.current_question_index > qIndex) {
        qIndex = s.current_question_index;
        advanced = true;
      } else if (s?.status !== "active") {
        console.log(` session status is ${s?.status} — stopping at round ${round - 1}.`);
        break;
      }
      await sleep(2000);
    }
    if (!advanced) {
      console.log(` timed out waiting for advance — stopping at round ${round - 1}.`);
      break;
    }
    console.log(" advanced.");
    const { data: qs } = await api.rpc("get_session_questions", { p_session_id: sess.id });
    const rows = Array.isArray(qs) ? qs : [];
    const order = Array.isArray(sess.question_order) && sess.question_order.length
      ? sess.question_order
      : rows.slice().sort((a, b) => a.q_position - b.q_position).map((r) => r.q_id);
    const qid = order[qIndex];
    const qrow = rows.find((r) => r.q_id === qid);
    if (!qrow) {
      console.error(`  Could not find question at index ${qIndex}. Stopping.`);
      break;
    }
    currentQ = {
      id: qid,
      type: qrow.q_question_type ?? "mcq",
      options: Array.isArray(qrow.q_options) ? qrow.q_options : [],
      min: qrow.q_number_min,
      max: qrow.q_number_max,
      timeLimit: qrow.q_time_limit_sec ?? sess.quiz?.time_per_question ?? 20,
    };
    console.log(`  Question ${round} live: type=${currentQ.type} · ${currentQ.options.length} options · ${currentQ.timeLimit}s limit`);
  }

  // Phase 4: submit answers for the current question.
  console.log(`\n  Round ${round}/${QUESTIONS}: submitting answers (burst ${BURST}, response time 1.5–8s)...`);
  const starts=liveChannels.map(c=>c.startAt(qIndex)).filter(Number.isFinite)
  if(starts.length===PLAYERS)startSpread.push(Math.max(...starts)-Math.min(...starts))
  coverage.add(currentQ.type)
  const unlock=(starts.length?Math.max(...starts):performance.now())+1000*(sess.live_controls?.reading??4)
  await sleep(Math.max(0,unlock-performance.now()))
  const answerTimes = [];
  let answerErrors = 0;
  const submissions=await runBurst(players, BURST, async (p, i) => {
    const payload=answerPayload(p,i)
    await sleep(Math.max(0,unlock+Math.min(currentQ.timeLimit*750,payload.p_response_ms)-performance.now()))
    let rpc="submit_"+answerRpcSuffix(currentQ.type)
    let args=payload
    if(sess.game_mode==="confidence_level"){
      const {p_participant_id,p_secret_token,p_question_id,p_response_ms,...pick}=payload
      rpc="submit_answer_confidence"
      args={p_participant_id,p_secret_token,p_question_id,p_response_ms,p_confidence_level:i%2?"safe":"confident",p_answer:Object.fromEntries(Object.entries(pick).map(([k,v])=>[k.slice(2),v]))}
    }
    const t0 = performance.now();
    const {error,data}=await withTimeout(api.rpc(rpc,args),15000,"submit");
    answerTimes.push(performance.now() - t0);
    if(error||!(Array.isArray(data)?data[0]:data)?.accepted)answerErrors++;
  });
  answerErrors+=submissions.filter(r=>r?.error).length;
  allAnswerTimes.push(...answerTimes);
  allAnswerErrors += answerErrors;
  const ansSum = summarize(answerTimes);
  console.log(`  Answers: ${players.length - answerErrors}/${players.length} OK · p95 ${fmt(ansSum.p95)} · ${answerErrors} errors`);

  // Phase 5: wait for reveal.
  console.log(`  Waiting for reveal (max ${currentQ.timeLimit + 15}s)...`);
  const revealDeadline = Date.now() + (currentQ.timeLimit + 15) * 1000;
  let revealed = false;
  while (Date.now() < revealDeadline && !revealed) {
    const { data: s } = await api.from("sessions").select("current_question_revealed").eq("id", sess.id).maybeSingle();
    revealed = !!s?.current_question_revealed;
    if (!revealed) await sleep(500);
  }
  await sleep(3000); // let straggler events land

  // Event deltas since last round (count() is cumulative per channel).
  const roundEventDeltas = liveChannels.map((c, idx) => {
    const now = c.count();
    const prev = channelLastCount[idx] ?? 0;
    channelLastCount[idx] = now;
    return now - prev;
  });
  allEventDeltas.push(...roundEventDeltas);
  const roundDelivered = roundEventDeltas.reduce((a, b) => a + b, 0);
  const roundExpected = liveChannels.length * answerTimes.length;

  const received=liveChannels.map(c=>c.revealAt(qIndex)).filter(Number.isFinite)
  if(revealed&&received.length===PLAYERS) {
    delivered++
    allRevealLatencies.push(Math.max(...received)-Math.min(...received))
  }

  console.log(`  Reveal: ${revealed ? "YES" : "NO — timeout"} · ${roundDelivered}/${roundExpected} events`);
}

// --- aggregate verdict ----------------------------------------------------
console.log("\n=== VERDICT ===");
const ansSumAll = summarize(allAnswerTimes);
const perChannelAll = summarize(allEventDeltas);
const expectedAll = PLAYERS;
const revealSumAll = summarize(allRevealLatencies);
const roundsCompleted = Math.floor(allAnswerTimes.length / Math.max(players.length, 1));
const verdicts = [
  ["Joins", players.length===PLAYERS&&joinSum.p95<3000, `p95 ${fmt(joinSum.p95)} — ${players.length}/${PLAYERS} joined`],
  ["Answers", allAnswerErrors===0&&ansSumAll.p95<1000, `p95 ${fmt(ansSumAll.p95)} — ${players.length*QUESTIONS - allAnswerErrors}/${players.length*QUESTIONS} accepted`],
  ["Realtime delivery", liveChannels.length===PLAYERS&&allEventDeltas.every(n=>n===expectedAll), `avg ${perChannelAll.avg.toFixed(0)}/${expectedAll} events per channel`],
  ["Rounds completed", roundsCompleted === QUESTIONS, `${roundsCompleted}/${QUESTIONS} rounds`],
  ["Question arrival spread",startSpread.length===QUESTIONS&&Math.max(...startSpread)<750,JSON.stringify(startSpread)],
  ["Reveal arrival spread", delivered===QUESTIONS && revealSumAll.max < 3000, revealSumAll.ok ? `max ${fmt(revealSumAll.max)}` : "no reveal observed"],
];
for (const [name, pass, detail] of verdicts) {
  console.log(`  ${pass ? "PASS" : "WARN"}  ${name.padEnd(20)} ${detail}`);
}
const allPass = verdicts.every(([, p]) => p);
console.log(allPass
  ? `\nStaging run passed. Repeat before setting a capacity limit.`
  : `\nSome checks missed — see the numbers above.`);

// --- cleanup -----------------------------------------------------------------
console.log(JSON.stringify({players:PLAYERS,burst:BURST,roundsCompleted,types:[...coverage],joins:joinSum,answers:ansSumAll,startSpread,revealSpread:allRevealLatencies,allPass}))
await Promise.allSettled(liveChannels.map(c=>c.client.removeChannel(c.channel)))
await cleanup(players, sess.id);
process.exit(allPass ? 0 : 1);

async function cleanup(playersToRemove, sessionId) {
  const ids = playersToRemove.map((p) => p.id);
  if (!ids.length) return;
  if(ids.length>80){for(let i=0;i<ids.length;i+=80)await cleanup(playersToRemove.slice(i,i+80),sessionId);return}
  console.log("\nCleaning up bots (answers, secrets, participants)...");
  try {
    await admin.from("answers").delete().eq("session_id", sessionId).in("participant_id", ids);
    await admin.from("participant_secrets").delete().in("participant_id", ids);
    const { error } = await admin.from("participants").delete().in("id", ids);
    if (error) console.warn(`  ⚠ participants cleanup: ${error.message}`);
    else console.log(`  Removed ${ids.length} bot participants. Real players untouched.`);
  } catch (e) {
    console.warn(`  ⚠ cleanup failed: ${e instanceof Error ? e.message : e} — remove bots manually in the dashboard.`);
  }
}
