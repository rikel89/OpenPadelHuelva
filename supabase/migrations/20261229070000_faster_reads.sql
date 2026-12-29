-- Lecturas más rápidas con muchos torneos acumulados. No cambia quién puede ver qué.
--
-- Las políticas llamaban a una función por cada fila de la tabla, también por las de torneos que no
-- se estaban consultando. Ahora calculan una vez por consulta la lista de lo que se puede ver.

create function private.my_registration_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select rp.registration_id
    from public.registration_players rp
   where rp.replaced_at is null and rp.player_id = (select private.current_player_id())
$$;

create function private.visible_draw_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select d.id
    from public.draws d
    join public.tournament_categories tc on tc.id = d.tournament_category_id
    join public.tournaments t on t.id = tc.tournament_id
   where (select private.is_admin())
      or (d.status = 'published' and t.status <> 'draft'
          and (t.draws_public is true
               or t.id in (
                 select mine.tournament_id
                   from public.registrations r
                   join public.tournament_categories mine on mine.id = r.tournament_category_id
                  where r.status = 'confirmed' and r.id in (select private.my_registration_ids()))))
$$;

revoke all on function private.my_registration_ids(), private.visible_draw_ids() from public;
grant execute on function private.my_registration_ids(), private.visible_draw_ids()
  to anon, authenticated;

-- La regla de qué cuadros se ven queda escrita en un solo sitio.
create or replace function private.can_view_draw(p_draw_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_draw_id in (select private.visible_draw_ids())
$$;

alter policy "cuadro visible" on public.draws
  using (id in (select private.visible_draw_ids()));
alter policy "cuadro visible" on public.draw_entries
  using (draw_id in (select private.visible_draw_ids()));
alter policy "cuadro visible" on public.matches
  using (draw_id in (select private.visible_draw_ids()));

alter policy "miembro o admin" on public.registrations
  using ((select private.is_admin()) or id in (select private.my_registration_ids()));
alter policy "miembro o admin" on public.registration_players
  using ((select private.is_admin()) or registration_id in (select private.my_registration_ids()));

create or replace function public.visible_pairs(p_tournament_id uuid)
returns table (
  registration_id uuid, tournament_category_id uuid, player_one text, player_two text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.tournament_category_id,
         case when s1.needs_review and not (select private.is_admin())
              then s1.submitted ->> 'display_name' else p1.display_name end,
         case when s2.needs_review and not (select private.is_admin())
              then s2.submitted ->> 'display_name' else p2.display_name end
    from public.registrations r
    join public.tournament_categories tc on tc.id = r.tournament_category_id
    join public.tournaments t on t.id = tc.tournament_id
    join public.registration_players rp1
      on rp1.registration_id = r.id and rp1.slot = 1 and rp1.replaced_at is null
    join public.players p1 on p1.id = rp1.player_id
    join public.registration_players rp2
      on rp2.registration_id = r.id and rp2.slot = 2 and rp2.replaced_at is null
    join public.players p2 on p2.id = rp2.player_id
    left join public.registration_submissions s1 on s1.registration_id = r.id and s1.slot = 1
    left join public.registration_submissions s2 on s2.registration_id = r.id and s2.slot = 2
   where t.id = p_tournament_id
     and (
       (select private.is_admin())
       or r.id in (select private.my_registration_ids())
       or (t.status <> 'draft' and r.status = 'confirmed'
           and (t.pairs_public is true or (select private.is_participant(p_tournament_id))))
       or exists (
         select 1 from public.draw_entries de
          where de.registration_id = r.id and de.draw_id in (select private.visible_draw_ids())
       )
     )
$$;

drop function private.is_member(uuid);
