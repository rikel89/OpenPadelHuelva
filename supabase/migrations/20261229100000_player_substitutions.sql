-- Sustituir a un jugador, también con el cuadro publicado (decisión de la empresa, 29/12/2026).
-- La pareja conserva su plaza, su cobro y su sitio en el cuadro. Solo lo hace la organización.
alter type public.email_kind add value 'player_added';
alter type public.email_kind add value 'player_removed';
alter type public.email_kind add value 'partner_changed';

-- Los partidos terminados que jugó quien sale: siguen en su historial y no pasan al de quien entra.
-- Se guardan los partidos y no la hora, porque un resultado puede anotarse o corregirse después.
alter table public.registration_players add column played_match_ids uuid[] not null default '{}';

--   p_player: {first_name, last_name, email, phone, birth_date, display_name} de quien entra.
--   p_consents: [{kind, document_version}]. La organización declara que tiene su permiso.
create function public.substitute_player(
  p_registration_id uuid,
  p_out_player_id uuid,
  p_player jsonb,
  p_consents jsonb,
  p_max_categories integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tournament public.tournaments;
  v_registration public.registrations;
  v_slot smallint;
  v_mate_slot smallint;
  v_mate_id uuid;
  v_profile public.player_private;
  v_review boolean := false;
  v_played uuid[];
  v_old_name text;
  v_removed jsonb;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- El mismo orden que las altas: torneo, categoría, inscripción y correo.
  select t.* into v_tournament
    from public.tournaments t
    join public.tournament_categories tc on tc.tournament_id = t.id
    join public.registrations r on r.tournament_category_id = tc.id
   where r.id = p_registration_id
     for no key update of t;
  if v_tournament.status in ('finished', 'archived', 'cancelled') then
    raise exception 'tournament_over' using errcode = 'P0001';
  end if;
  v_registration := private.lock_registration_as_admin(p_registration_id);
  perform pg_advisory_xact_lock(hashtextextended(p_player ->> 'email', 0));
  -- Ningún resultado se anota a la vez: así se sabe quién jugó cada partido.
  perform 1 from public.draws
    where tournament_category_id = v_registration.tournament_category_id and status = 'published' for update;

  select slot into v_slot from public.registration_players
   where registration_id = p_registration_id and player_id = p_out_player_id and replaced_at is null;
  if not found then
    raise exception 'player_not_in_pair' using errcode = 'P0001';
  end if;
  v_mate_slot := 3 - v_slot;
  select player_id into v_mate_id from public.registration_players
   where registration_id = p_registration_id and slot = v_mate_slot and replaced_at is null;

  select * into v_profile from public.player_private where email = p_player ->> 'email';
  if found then
    if exists (
      select 1 from public.registration_players rp
       where rp.tournament_category_id = v_registration.tournament_category_id
         and rp.player_id = v_profile.player_id and rp.replaced_at is null and rp.is_live
    ) then
      raise exception 'player_already_registered' using errcode = 'P0001';
    end if;
    if (
      select count(*)
        from public.registration_players rp
        join public.registrations r on r.id = rp.registration_id
        join public.tournament_categories tc on tc.id = r.tournament_category_id
       where tc.tournament_id = v_tournament.id
         and rp.player_id = v_profile.player_id and rp.replaced_at is null
         and private.occupies_place(r.status, r.hold_expires_at)
    ) >= p_max_categories then
      raise exception 'player_in_too_many_categories' using errcode = 'P0001';
    end if;
    -- Igual que en las altas: la ficha no cambia y, si los datos difieren, se revisan.
    v_review :=
      private.comparable_name(v_profile.first_name || ' ' || v_profile.last_name)
        <> private.comparable_name((p_player ->> 'first_name') || ' ' || (p_player ->> 'last_name'))
      or v_profile.phone <> p_player ->> 'phone'
      or v_profile.birth_date <> (p_player ->> 'birth_date')::date;
  else
    insert into public.players (display_name) values (p_player ->> 'display_name')
      returning id into v_profile.player_id;
    insert into public.player_private (player_id, first_name, last_name, email, phone, birth_date)
    values (v_profile.player_id, p_player ->> 'first_name', p_player ->> 'last_name',
      p_player ->> 'email', p_player ->> 'phone', (p_player ->> 'birth_date')::date);
  end if;

  select coalesce(array_agg(m.id), '{}') into v_played
    from public.matches m
    join public.draws d on d.id = m.draw_id
   where d.tournament_category_id = v_registration.tournament_category_id and d.status = 'published'
     and p_registration_id in (m.registration_a_id, m.registration_b_id)
     and m.status = 'finished' and m.outcome <> 'bye'
     and not exists (
       select 1 from public.registration_players prev
        where prev.registration_id = p_registration_id and prev.slot = v_slot
          and m.id = any (prev.played_match_ids));
  -- Lo jugado quedaría a nombre de la ficha de ese correo, que puede ser de otra persona.
  if v_played <> '{}' and private.is_under_review(p_registration_id, v_slot) then
    raise exception 'player_under_review' using errcode = 'P0001';
  end if;

  v_old_name := private.shown_name(p_registration_id, v_slot);
  v_removed := private.email_registration(p_registration_id, v_slot);

  update public.registration_players
     set replaced_at = now(), played_match_ids = v_played
   where registration_id = p_registration_id and slot = v_slot and replaced_at is null;
  insert into public.registration_players (registration_id, tournament_category_id, player_id, slot)
  values (p_registration_id, v_registration.tournament_category_id, v_profile.player_id, v_slot);
  update public.registration_submissions
     set submitted = p_player, needs_review = v_review, created_at = now()
   where registration_id = p_registration_id and slot = v_slot;
  if not found then
    insert into public.registration_submissions (registration_id, slot, submitted, needs_review)
    values (p_registration_id, v_slot, p_player, v_review);
  end if;
  insert into public.registration_consents
    (registration_id, player_id, kind, document_version, accepted_in_person)
  select p_registration_id, v_profile.player_id, c.kind, c.document_version, false
    from jsonb_to_recordset(p_consents) as c (kind public.consent_kind, document_version text)
  on conflict do nothing;
  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  values (auth.uid(), 'player_substituted', 'registrations', p_registration_id::text,
    jsonb_build_object('slot', v_slot, 'out', p_out_player_id, 'in', v_profile.player_id));

  if not private.is_running_tournament(v_tournament.id) then
    return;
  end if;
  update public.email_messages set status = 'skipped'
   where registration_id = p_registration_id and player_id = p_out_player_id and status in ('pending', 'failed');
  insert into public.email_messages (kind, tournament_id, registration_id, player_id, payload, expires_at)
  values
    ('player_removed', v_tournament.id, p_registration_id, p_out_player_id, v_removed, now() + interval '3 days'),
    ('player_added', v_tournament.id, p_registration_id, v_profile.player_id,
      private.email_registration(p_registration_id, v_slot), now() + interval '3 days'),
    ('partner_changed', v_tournament.id, p_registration_id, v_mate_id,
      private.email_registration(p_registration_id, v_mate_slot)
        || jsonb_build_object('previous_partner', v_old_name), now() + interval '3 days');
  -- Quien entra no recibió la hora de los partidos ya asignados.
  insert into public.email_messages (kind, tournament_id, registration_id, player_id,
    match_id, match_at, match_court_id, payload, expires_at)
  select 'match_scheduled', v_tournament.id, p_registration_id, v_profile.player_id,
         m.id, m.scheduled_at, m.court_id,
         private.email_registration(p_registration_id, v_slot) || jsonb_build_object(
           'match', private.email_match(m.id, p_registration_id), 'previous', null),
         m.scheduled_at
    from public.matches m
    join public.draws d on d.id = m.draw_id
   where d.tournament_category_id = v_registration.tournament_category_id and d.status = 'published'
     and p_registration_id in (m.registration_a_id, m.registration_b_id)
     and m.status not in ('finished', 'cancelled') and m.scheduled_at > now()
   order by m.scheduled_at;
end $$;

revoke all on function public.substitute_player(uuid, uuid, jsonb, jsonb, integer) from public, anon;
grant execute on function public.substitute_player(uuid, uuid, jsonb, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Historial: cada partido es de quien lo jugó
-- ---------------------------------------------------------------------------
drop function public.player_entries(uuid);

-- Si un partido terminado de la pareja lo jugó esta persona. Quien sigue tiene los que nadie jugó en su puesto.
create function private.played_by(p_member public.registration_players, p_match_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_member.replaced_at is not null then p_match_id = any (p_member.played_match_ids)
    else not exists (
      select 1 from public.registration_players prev
       where prev.registration_id = p_member.registration_id and prev.slot = p_member.slot
         and p_match_id = any (prev.played_match_ids)) end
$$;
revoke all on function private.played_by(public.registration_players, uuid) from public;

-- Participaciones de un jugador, una por compañero. Los resultados salen de los cuadros, con sus permisos.
--   only_match_ids:     los partidos que jugaron juntos, si alguno de los dos ya no sigue. Null si siguen.
--   excluded_match_ids: si siguen, los que jugó otra persona en el puesto de alguno.
create function public.player_entries(p_player_id uuid)
returns table (
  entry_key text, registration_id uuid, player_name text, partner_id uuid, partner_name text,
  only_match_ids uuid[], excluded_match_ids uuid[],
  category_slug text, category_name text,
  tournament_id uuid, tournament_slug text, tournament_name text,
  tournament_status public.tournament_status, starts_on date, ends_on date
)
language sql stable security definer set search_path = '' as $$
  with viewer as (
    select private.is_admin() as is_admin,
           coalesce(p_player_id = private.current_player_id(), false) as is_self
  )
  select rp.id || '/' || mate.id, r.id, p.display_name,
         case when viewer.is_admin or mate.replaced_at is not null
                or not private.is_under_review(r.id, mate.slot) then mate.player_id end,
         case when mate.replaced_at is null then private.shown_name(r.id, mate.slot)
              else mate_player.display_name end,
         together.only_ids,
         array(select unnest(prev.played_match_ids) from public.registration_players prev
                where prev.registration_id = r.id),
         c.slug, c.name, t.id, t.slug, t.name, t.status, t.starts_on, t.ends_on
    from viewer
    join public.players p on p.id = p_player_id
    join public.registration_players rp on rp.player_id = p.id
    join public.registrations r on r.id = rp.registration_id and r.status = 'confirmed'
    join public.registration_players mate on mate.registration_id = r.id and mate.slot <> rp.slot
    join public.players mate_player on mate_player.id = mate.player_id
    cross join lateral (
      select case when rp.replaced_at is not null or mate.replaced_at is not null then array(
        select id from unnest(rp.played_match_ids || mate.played_match_ids) id
         where private.played_by(rp, id) and private.played_by(mate, id)
         group by id) end as only_ids
    ) together
    join public.tournament_categories tc on tc.id = r.tournament_category_id
    join public.categories c on c.id = tc.category_id
    join public.tournaments t on t.id = tc.tournament_id
   where (together.only_ids is null or together.only_ids <> '{}')
     and (viewer.is_admin or viewer.is_self
      or (t.status <> 'draft' and t.pairs_public
          and (rp.replaced_at is not null or not private.is_under_review(r.id, rp.slot))))
$$;
revoke all on function public.player_entries(uuid) from public, anon;
grant execute on function public.player_entries(uuid) to authenticated, service_role;

-- Igual que antes, salvo que ya no escribe a quien ha salido de la pareja.
create or replace function private.email_match_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
  v_tournament_id uuid;
  v_playable boolean;
  v_row record;
  v_told record;
  v_at timestamptz;
  v_court_id uuid;
  v_kind public.email_kind;
begin
  -- Varios cambios de la misma transacción se ven ya terminados.
  select * into v_match from public.matches where id = new.id;
  if not found or (v_match.status = 'finished' and v_match.outcome <> 'bye') then
    return null;
  end if;
  select tc.tournament_id into v_tournament_id
    from public.draws d join public.tournament_categories tc on tc.id = d.tournament_category_id
   where d.id = v_match.draw_id and d.status = 'published';
  if not found or not private.is_running_tournament(v_tournament_id) then
    return null;
  end if;
  v_playable := v_match.status not in ('finished', 'cancelled');

  for v_row in
    with current_players as (
      select rp.player_id, rp.registration_id, rp.slot
        from public.registration_players rp
       where v_playable and rp.replaced_at is null
         and (rp.registration_id = v_match.registration_a_id or rp.registration_id = v_match.registration_b_id)
    )
    select cp.*, true as plays from current_players cp
    union all
    -- A quien se le dijo que jugaba y ya no.
    select distinct rp.player_id, rp.registration_id, rp.slot, false
      from public.email_messages e
      join public.registration_players rp
        on rp.registration_id = e.registration_id and rp.player_id = e.player_id
       -- A quien sustituyeron ya se le dijo que no juega.
       and rp.replaced_at is null
     where e.match_id = v_match.id
       and not exists (select 1 from current_players cp where cp.player_id = e.player_id)
     order by registration_id, slot
  loop
    v_at := case when v_row.plays then v_match.scheduled_at end;
    v_court_id := case when v_row.plays then v_match.court_id end;

    select e.match_at, e.match_court_id, e.payload #>> '{match,court}' as court into v_told
      from public.email_messages e
     where e.match_id = v_match.id and e.player_id = v_row.player_id
       and e.status in ('pending', 'sending', 'sent')
     order by e.seq desc limit 1;
    continue when v_told.match_at is not distinct from v_at
      and (v_at is null or v_told.match_court_id is not distinct from v_court_id);

    -- Un aviso anterior sin enviar se descarta: la comparación es con lo que el jugador sabe.
    update public.email_messages set status = 'skipped'
     where match_id = v_match.id and player_id = v_row.player_id
       and status in ('pending', 'failed') and kind <> 'draw_published';
    select e.match_at, e.match_court_id, e.payload #>> '{match,court}' as court into v_told
      from public.email_messages e
     where e.match_id = v_match.id and e.player_id = v_row.player_id
       and e.status in ('pending', 'sending', 'sent')
     order by e.seq desc limit 1;
    continue when v_told.match_at is not distinct from v_at
      and (v_at is null or v_told.match_court_id is not distinct from v_court_id);

    -- De una hora que ya ha pasado no se avisa: se está anotando a posteriori.
    continue when coalesce(v_at, v_told.match_at) <= now();
    v_kind := case
      when v_at is not null and v_told.match_at is null then 'match_scheduled'
      when v_at is not null then 'match_changed'
      when v_row.plays then 'match_unscheduled'
      else 'match_removed' end;

    insert into public.email_messages (kind, tournament_id, registration_id, player_id,
      match_id, match_at, match_court_id, payload, expires_at)
    values (v_kind, v_tournament_id, v_row.registration_id, v_row.player_id,
      v_match.id, v_at, v_court_id,
      private.email_registration(v_row.registration_id, v_row.slot) || jsonb_build_object(
        'match', private.email_match(v_match.id, v_row.registration_id),
        'previous', case when v_told.match_at is not null then
          jsonb_build_object('at', v_told.match_at, 'court', v_told.court) end),
      coalesce(v_at, v_told.match_at));
  end loop;
  return null;
end $$;
