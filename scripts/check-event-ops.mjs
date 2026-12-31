// Disposable PostgreSQL fixture. No network credentials.
import fs from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const migration = (name) =>
  fs.readFileSync(
    "supabase/migrations/" + fs.readdirSync("supabase/migrations").find((f) => f.includes(name)),
    "utf8",
  );
const trigger = migration("confidence_level_settings").match(
  /create or replace function public.tg_broadcast_game_event[\s\S]*?\$function\$;/i,
)[0];
const one = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
const run = (sql) => db.exec(sql);
const owner = "00000000-0000-4000-8000-000000000001",
  other = owner.slice(0, -1) + "2";
try {
  await run(`create role anon;create role authenticated;create schema auth;create schema realtime;
set app.uid='${owner}';
create function auth.uid() returns uuid language sql set search_path=public as $$ select current_setting('app.uid')::uuid $$;
create function is_admin() returns boolean language sql set search_path=public as $$select auth.uid()='${owner}'$$;
create function can(uuid,text,uuid) returns boolean language sql set search_path=public as $$select $1='${other}'$$;
create table sessions(id uuid primary key,code text,status text,host_id uuid,quiz_id uuid,league_id uuid,autonomous boolean default false,question_order jsonb,current_question_index int,current_question_started_at timestamptz,current_question_revealed boolean default false,paused_at timestamptz,show_board_index int,time_added_ms int,skipped_question_ids uuid[] default '{}');
create table participants(id uuid primary key,session_id uuid,nickname text,team_id uuid,score int default 50,streak int default 1,confidence_streak int default 2,joined_at timestamptz default now());
create table answers(session_id uuid,participant_id uuid,question_id uuid,points int,is_correct boolean,confidence_level text,primary key(participant_id,question_id));
create table questions(id uuid,quiz_id uuid,position int);
create table profiles(id uuid,username text);insert into profiles values('${other}','second');
create table competitions(session_id uuid);
create table log(payload jsonb,kind text);
create function realtime.send(jsonb,text,text,boolean) returns void language sql set search_path=public as $$insert into log values($1,$2)$$;
create function pause_session(uuid) returns void language sql set search_path=public as $$update sessions set paused_at=now() where id=$1$$;
create function resume_session(uuid) returns void language sql set search_path=public as $$update sessions set paused_at=null where id=$1$$;
create function is_session_host(uuid) returns boolean language sql set search_path=public as $$select host_id=auth.uid() from sessions where id=$1$$;
${trigger}
${migration("20260725055144").match(/CREATE OR REPLACE FUNCTION public.skip_current_question[\s\S]*?\$\$;/i)[0]}
create trigger score after update on participants for each row execute function tg_broadcast_game_event();
create trigger submitted after insert on answers for each row execute function tg_broadcast_game_event();
${migration("event_operations")}
insert into sessions(id,code,status,host_id,quiz_id,question_order,current_question_index) values(gen_random_uuid(),'TEST','lobby',auth.uid(),gen_random_uuid(),jsonb_build_array(gen_random_uuid(),gen_random_uuid()),-1);
insert into questions select (question_order->>0)::uuid,quiz_id,0 from sessions;`);
  const op = (name, version = "recovery_version") =>
    one(
      `select event_control(id,current_question_index,${version},current_question_started_at,'${name}','second') from sessions`,
    );
  const pulse = () => one("select event_pulse(id,true,22,true,0,true) from sessions");
  const answers =
    "insert into answers select s.id,p.id,(s.question_order->>0)::uuid,12,true,null from participants p join sessions s on s.id=p.session_id";
  for (const n of [30, 60, 100, 200, 500, 1000]) {
    await run(
      `update sessions set status='lobby';delete from participants;delete from log;insert into participants(id,session_id,nickname) select gen_random_uuid(),id,i::text from sessions,generate_series(1,${n})i;update sessions set status='active',current_question_index=0,current_question_started_at=now(),current_question_revealed=false;`,
    );
    await pulse();
    await run(
      "update private.live_ops set seen=now()-interval '10 seconds';update participants set score=score+1",
    );
    assert.equal(await one("select count(*)::int from log where kind='game:answer'"), n);
    await run("delete from log");
    await pulse();
    await op("freeze");
    await assert.rejects(run(answers), /paused/);
    await op("resume");
    await run(answers + ";update participants set score=62,streak=3");
    await pulse();
    assert.equal(await one("select count(*)::int from log"), 1);
    assert.equal(
      await one("select jsonb_array_length(payload->'rows') from log where kind='game:batch'"),
      n,
    );
    await run(
      "update sessions set current_question_revealed=true;update participants set score=123",
    );
    await op("recalculate");
    assert.equal(await one("select max(score) from participants"), 62);
    await op("reopen");
    assert.equal((await op("export")).length, n);
    assert.equal((await op("restart")).affected, n);
    assert.equal(await one("select count(*)::int from answers"), 0);
    assert.equal(await one("select min(score) from participants"), 50);
    assert.equal(await one("select max(streak) from participants"), 1);
    console.log(n, "fixture seats passed");
  }
  await assert.rejects(op("restart", 0), /changed/);
  await op("void");
  assert.equal(await one("select current_question_index from sessions"), 1);
  await op("recover");
  await op("transfer");
  await assert.rejects(op("recover"), /denied/);
  assert.equal((await one("select event_monitor()")).events[0].action, "transfer");
  await run(`set app.uid='${other}'`);
  await assert.rejects(one("select event_monitor()"), /Admin/);
  assert.equal((await one("select event_deck(id) from sessions")).length, 1);
  await op("recover");
  console.log("Transfer, stale commands, skip, report access and recovery passed");
} catch (e) {
  console.error(e.message, e.where, e.detail, e.stack?.slice(0, 340));
  process.exitCode = 1;
} finally {
  await db.close();
}
