// Standalone check using @electric-sql/pglite 0.6.4. Run from repository root with node.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const ids = [1, 2, 3].map((i) => "00000000-0000-4000-8000-00000000000" + i);
await db.exec(`create schema auth; create role anon; create role authenticated;create table auth.users(id uuid primary key); insert into auth.users values ('${ids.join("'),('")}');
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
create table profiles(id uuid, username text);create table platform_settings(id int,arena_open boolean); insert into platform_settings values(1,true);
create table questions(quiz_id int,text text,options jsonb,correct_index int,question_type text,is_playable boolean);
insert into questions select 1,'Pick A '||i,'["A","B"]',0,'mcq',true from generate_series(1,30)i;
create function get_arena_quizzes() returns table(id int) language sql as $$select 1$$;`);
await db.exec(fs.readFileSync("supabase/migrations/20261229090000_brainbolt_play.sql", "utf8"));
async function call(n, a, g = null, s = null, c = null) {
  await db.exec("set test.uid='" + ids[n] + "';set role authenticated");
  try {
    return (await db.query("select bolt_play($1,$2,$3,$4) as r", [a, g, s, c])).rows[0].r;
  } finally {
    await db.exec("reset role");
  }
}
const start = async (id) =>
  db.query("update bolt_games set starts=now()-interval '1 second' where id=$1", [id]);
let { id } = await call(0, "quick");
assert.equal((await call(0, "quick")).id, id);
assert.equal((await call(1, "quick")).id, id);
await assert.rejects(call(2, "read", id));
assert.equal((await call(1, "answer", id, 0, 0)).step, 0);
await start(id);
let q = await call(0, "read", id);
assert.equal(q.question.key, undefined);
assert.deepEqual(q.question, (await call(1, "read", id)).question);
for (let i = 0; i < 5; i++) {
  await call(0, "answer", id, i, 0);
  assert.equal((await call(0, "answer", id, i, 0)).step, i + 1);
}
assert.equal((await call(0, "read", id)).status, "pending");
for (let i = 0; i < 5; i++) await call(1, "answer", id, i, 1);
assert.equal((await call(0, "read", id)).status, "done");
assert.equal((await call(0, "quick_board")).board[0].value, 1);
let f = await call(0, "friend");
assert.equal((await call(1, "read", f.id)).status, "invite");
await assert.rejects(call(0, "join", f.id));
await call(1, "join", f.id);
await assert.rejects(call(2, "join", f.id));
let solo = await call(1, "survival");
await start(solo.id);
for (let i = 0; i < 3; i++) assert.equal((await call(1, "answer", solo.id, i, 1)).lives, 2 - i);
assert.equal((await call(1, "read", solo.id)).status, "done");
let blitz = await call(2, "blitz");
await start(blitz.id);
await call(2, "answer", blitz.id, 0, 0);
await db.query("update bolt_games set expires=now() where id=$1", [blitz.id]);
assert.equal((await call(2, "answer", blitz.id, 1, 0)).points, 100);
assert.equal((await call(2, "blitz_board")).board[0].value, 100);
let abandoned = await call(0, "quick");
await db.query("update bolt_games set last_seen=now()-interval '1 minute' where id=$1", [
  abandoned.id,
]);
assert.notEqual((await call(1, "quick")).id, abandoned.id);
assert.equal((await call(0, "cancel", abandoned.id)).status, "expired");
await db.exec("set role authenticated");
await assert.rejects(db.query("select deck from bolt_games"));
await db.exec("reset role; set role anon");
await assert.rejects(db.query("select bolt_play('boards')"));
await db.exec("reset role;update platform_settings set arena_open=false");
await assert.rejects(call(1, "boards"));
console.log("Play SQL checks passed");
await db.close();
