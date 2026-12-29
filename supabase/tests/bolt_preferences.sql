begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","is_anonymous":false}';
insert into public.bolt_preferences values (auth.uid(),'Balanced','Recall',true);
update public.bolt_preferences set style='Simpler';
do $$begin
 assert (select style='Simpler' from public.bolt_preferences);
 assert not has_table_privilege('anon','public.bolt_preferences','select');
 begin
 update public.bolt_preferences set owner='10000000-0000-4000-8000-000000000002';
 raise exception 'Owner change allowed';
 exception when insufficient_privilege then null;
 end;
 begin
 update public.bolt_preferences set focus='free text';
 raise exception 'Invalid value allowed';
 exception when check_violation then null;
 end;
end$$;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000002","is_anonymous":false}';
do $$begin
 assert not exists(select from public.bolt_preferences);
 delete from public.bolt_preferences;
 assert not found;
 begin
 insert into public.bolt_preferences values ('10000000-0000-4000-8000-000000000001','Balanced','Recall',true);
 raise exception 'Cross-user insert allowed';
 exception when insufficient_privilege then null;
 end;
end$$;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","is_anonymous":true}';
do $$begin assert not exists(select from public.bolt_preferences); end$$;
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","is_anonymous":false}';
do $$begin delete from public.bolt_preferences; assert found; end$$;
rollback;
