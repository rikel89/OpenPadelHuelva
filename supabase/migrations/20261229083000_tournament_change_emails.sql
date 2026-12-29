-- Aviso a los inscritos cuando cambian las fechas o la sede del torneo (decisión de la empresa, 29/12/2026).
alter type public.email_kind add value 'tournament_changed';

create function private.email_tournament_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_payload jsonb;
  v_old jsonb;
  v_previous jsonb;
  v_player_id uuid;
begin
  if not private.is_running_tournament(new.id) then
    return null;
  end if;
  v_payload := private.email_tournament(new.id);
  select jsonb_build_object('starts_on', old.starts_on, 'ends_on', old.ends_on,
           'club', c.name, 'city', c.city)
    into v_old
    from (select 1) x left join public.clubs c on c.id = old.club_id;

  -- Un solo correo por jugador, aunque esté en dos categorías.
  for v_player_id in
    select distinct rp.player_id
      from public.registration_players rp
      join public.registrations r on r.id = rp.registration_id
      join public.tournament_categories tc on tc.id = r.tournament_category_id
     where tc.tournament_id = new.id and r.status = 'confirmed' and rp.replaced_at is null
  loop
    -- Si el cambio anterior no llegó a salir, se compara con lo que el jugador sabía antes de él.
    select e.payload -> 'previous' into v_previous
      from public.email_messages e
     where e.tournament_id = new.id and e.player_id = v_player_id
       and e.kind = 'tournament_changed' and e.status in ('pending', 'failed')
     order by e.seq limit 1;
    v_previous := coalesce(v_previous, v_old);
    update public.email_messages set status = 'skipped'
     where tournament_id = new.id and player_id = v_player_id
       and kind = 'tournament_changed' and status in ('pending', 'failed');

    -- Volver a lo que ya sabía no es ninguna novedad.
    continue when (v_payload -> 'tournament') @> v_previous;
    insert into public.email_messages (kind, tournament_id, player_id, payload, expires_at)
    values ('tournament_changed', new.id, v_player_id,
      v_payload || jsonb_build_object('previous', v_previous), now() + interval '3 days');
  end loop;
  return null;
end $$;

create trigger email_tournament_change
  after update of starts_on, ends_on, club_id on public.tournaments
  for each row when ((old.starts_on, old.ends_on, old.club_id) is distinct from (new.starts_on, new.ends_on, new.club_id))
  execute function private.email_tournament_change();

revoke all on function private.email_tournament_change() from public;
