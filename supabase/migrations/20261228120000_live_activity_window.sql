-- Read-side only. Retain joinable lobbies, ownership rules and all historical rows.
do $migration$
declare
  patch record;
  definition text;
begin
  for patch in select * from (values
    ('public.admin_platform_stats()',
     $s$FROM public.sessions WHERE status IN ('active','question_results')$s$,
     $s$FROM public.sessions WHERE status IN ('active','question_results') AND current_question_started_at >= now() - interval '24 hours'$s$),
    ('public.list_public_leagues()',
     $s$AND game.status IN ('active','question_results')$s$,
     $s$AND game.status IN ('active','question_results') AND game.current_question_started_at >= now() - interval '24 hours'$s$),
    ('public.admin_live_sessions()',
     $s$WHERE s.status <> 'ended' AND public.is_admin()$s$,
     $s$WHERE (s.status = 'lobby' OR (s.status IN ('active','question_results') AND s.current_question_started_at >= now() - interval '24 hours')) AND public.is_admin()$s$),
    ('public.admin_live_sessions()',
     'ORDER BY s.created_at DESC',
     $s$ORDER BY (s.status = 'lobby'), s.created_at DESC$s$)
  ) as patches(signature, original, replacement)
  loop
    definition := pg_get_functiondef(patch.signature::regprocedure);
    continue when position(patch.replacement in definition)>0;
    if position(patch.original in definition)=0 then
      raise exception 'Unexpected definition of %', patch.signature;
    end if;
    execute replace(definition,patch.original,patch.replacement);
  end loop;
end $migration$;
