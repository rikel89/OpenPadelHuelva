-- Premios de un torneo: se sustituyen todos a la vez, en el orden en que llegan.
-- p_prizes: [{title, tournament_category_id, bracket}]. Sin categoría o sin cuadro, el premio vale para todos.
create function public.save_tournament_prizes(p_tournament_id uuid, p_prizes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- Dos guardados simultáneos no deben mezclar sus listas.
  perform 1 from public.tournaments where id = p_tournament_id for update;

  delete from public.tournament_prizes where tournament_id = p_tournament_id;
  insert into public.tournament_prizes
    (tournament_id, tournament_category_id, bracket, title, sort_order)
  select p_tournament_id, (prize ->> 'tournament_category_id')::uuid,
         (prize ->> 'bracket')::public.bracket_kind, prize ->> 'title', position
    from jsonb_array_elements(p_prizes) with ordinality as x (prize, position);
end $$;

revoke all on function public.save_tournament_prizes(uuid, jsonb) from public, anon;
grant execute on function public.save_tournament_prizes(uuid, jsonb) to authenticated;
