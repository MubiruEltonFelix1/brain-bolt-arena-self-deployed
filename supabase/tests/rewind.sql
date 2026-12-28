-- Run on a disposable local database after migrations.
begin;
do $$
declare
 p uuid := gen_random_uuid();
 second_player uuid := gen_random_uuid();
 r jsonb;
 move jsonb;
begin
 assert not has_function_privilege('anon','public.rewind_game(text,uuid,jsonb)','EXECUTE');
 assert not has_function_privilege('authenticated','public.publish_rewind()','EXECUTE');
 insert into public.rewind_editions(questions) values
 ('[{"kind":"Type it","prompt":"Test","key":["Golden"],"options":[],"seconds":15,"points":2}]');
 r:=public.rewind_game('start',p,'{}');
 assert not (r->'question' ? 'key');
 move:=jsonb_build_object('run',r->'run','index',0,'picks',jsonb_build_array('golden'));
 r:=public.rewind_game('answer',p,move);
 assert r->>'score'='2' and r->>'maximum'='2';
 assert r->>'percent' is null;
 assert public.rewind_game('answer',p,move)->>'score'='2';
 assert (select count(*) from public.spotlight_responses where run=(r->>'run')::uuid)=1;
 assert exists(select from public.spotlight_runs where run=(r->>'run')::uuid and campaign='rewind' and score=2);
 r:=public.rewind_game('start',second_player,'{}');
 r:=public.rewind_game('answer',second_player,move||jsonb_build_object('run',r->'run'));
 assert r->>'percent'='0' and r->>'rank'='1';
end $$;
rollback;
