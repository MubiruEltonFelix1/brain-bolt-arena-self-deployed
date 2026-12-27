-- Preserve the installed access checks, return columns and other metrics.
-- A league PIN indicates a joinable lobby, not a running match.
do $migration$
declare
  stats text := pg_get_functiondef('public.admin_platform_stats()'::regprocedure);
  leagues text := pg_get_functiondef('public.list_public_leagues()'::regprocedure);
  old_count text := $s$FROM public.sessions WHERE status NOT IN ('ended')$s$;
  new_count text := $s$FROM public.sessions WHERE status IN ('active','question_results')$s$;
  old_flag text := '(public.league_live_pin(l.id) IS NOT NULL) AS is_live';
  new_flag text := $s$EXISTS (
        SELECT FROM public.competitions match
        JOIN public.sessions game ON game.id = match.session_id
        WHERE match.league_id = l.id AND match.status = 'running'
          AND game.status IN ('active','question_results')
      ) AS is_live$s$;
begin
  if position(old_count in stats)>0 then
    execute replace(stats,old_count,new_count);
  elsif position(new_count in stats)=0 then
    raise exception 'Unexpected admin_platform_stats definition';
  end if;
  if position(old_flag in leagues)>0 then
    execute replace(leagues,old_flag,new_flag);
  elsif position(new_flag in leagues)=0 then
    raise exception 'Unexpected list_public_leagues definition';
  end if;
end $migration$;
