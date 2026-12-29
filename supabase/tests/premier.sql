-- Exercise the 2026 edition in an isolated test database.
begin;
do $$
declare
 player uuid := gen_random_uuid();
 deck jsonb;
 r jsonb;
 move jsonb;
begin
 assert not has_function_privilege('anon','public.premier_game(text,uuid,jsonb)','execute');
 select questions into strict deck from public.premier_editions where version=1;
 r:=public.premier_game('start',player,'{}');
 for i in 0..14 loop
   assert not (r->'question' ? 'key');
   move:=jsonb_build_object('run',r->'run','index',i,'picks',deck->i->'key');
   r:=public.premier_game('answer',player,move);
   assert r->'reveal'->>'win'='true';
   if i<14 then r:=public.premier_game('next',player,move); end if;
 end loop;
 assert r->>'score'='16' and r->>'maximum'='16';
 perform public.premier_engagement((r->>'run')::uuid,player,'whatsapp');
 perform public.premier_engagement((r->>'run')::uuid,gen_random_uuid(),'whatsapp');
 assert exists(select from public.spotlight_runs where run=(r->>'run')::uuid and campaign='premier' and whatsapp_clicks=1);
end $$;
rollback;
