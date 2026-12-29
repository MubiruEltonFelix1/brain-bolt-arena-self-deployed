begin;
delete from public.ai_lab_runs;
update public.ai_lab_settings set cap=100, revision=0,disabled='{}';
delete from public.ai_usage_log where capability='ai.kill_switch_toggled';
do $$
declare
 a uuid:=gen_random_uuid();
 p jsonb:=jsonb_build_object('batch',gen_random_uuid(),'task','quiz','revision',0,'entries','[{"model":"lite","reserved":60},{"model":"micro","reserved":40}]'::jsonb);
begin
 assert not has_function_privilege('anon','public.ai_lab(text,uuid,jsonb)','execute');
 assert not has_function_privilege('authenticated','public.ai_lab(text,uuid,jsonb)','execute');
 assert not has_table_privilege('authenticated','public.ai_lab_runs','select');
 assert public.ai_lab('reserve',a,p)?'ok';
 assert public.ai_lab('reserve',a,p)->>'error' like 'Wait%';
 update public.ai_lab_runs set started=now()-interval '1 minute';
 assert public.ai_lab('reserve',gen_random_uuid(),p)->>'error' like 'Comparison%';
 perform public.ai_lab('finish',a,p||'{"model":"micro","outcome":"ok","cost":10}');
 perform public.ai_lab('finish',a,p||'{"model":"lite","outcome":"timeout","cost":null}');
 assert public.ai_lab('status',a,p) @> '{"used":70,"held":60}';
 assert public.ai_lab('settings',a,'{"revision":0,"cap":100,"disabled":["lite"],"profiles":{}}')? 'stats';
 assert public.ai_lab('reserve',a,p)?'error';
 assert public.ai_lab('reserve',a,p||'{"revision":1}')->>'error' like 'Check%';
end $$;
rollback;
