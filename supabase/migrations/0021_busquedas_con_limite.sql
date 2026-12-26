-- La pantalla de estadísticas necesita ver más de 10 búsquedas sin resultado.
-- Se reemplaza la función (no puede convivir con la anterior: una llamada con un solo dato sería ambigua).
begin;

drop function public.busquedas_sin_resultado(integer);

create function public.busquedas_sin_resultado(p_dias integer default 30, p_limite integer default 10)
returns table (clave text, veces bigint)
language sql stable set search_path = public
as $$
  select b.clave, sum(b.veces)::bigint
    from public.tienda_busquedas_dia b
   where b.dia > (now() at time zone 'America/Argentina/Buenos_Aires')::date - greatest(least(p_dias, 365), 1)
   group by b.clave order by 2 desc, 1 limit greatest(least(p_limite, 100), 1);
$$;
revoke execute on function public.busquedas_sin_resultado(integer, integer) from public, anon;
grant execute on function public.busquedas_sin_resultado(integer, integer) to authenticated;

commit;
