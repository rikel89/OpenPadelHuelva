-- Pistas de cada sede y horario de los partidos. El motor (src/modules/competition/schedule.ts)
-- detecta los conflictos; estas funciones guardan todo o nada.

-- Cambia con cada horario guardado: dos personas asignando a la vez no ocupan la misma pista.
alter table public.tournaments add column schedule_version integer not null default 1;

-- La versión no es un cambio que interese en el registro: cada partido ya anota el suyo.
create or replace function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  v_changes jsonb;
begin
  select coalesce(jsonb_object_agg(k.key, jsonb_build_object('old', v_old -> k.key, 'new', v_new -> k.key)), '{}')
    into v_changes
    from jsonb_object_keys(v_old || v_new) as k (key)
   where k.key not in ('id', 'created_at', 'updated_at', 'schedule_version')
     and v_old -> k.key is distinct from v_new -> k.key;

  if tg_op <> 'UPDATE' or v_changes <> '{}' then
    insert into public.audit_log (actor_id, action, entity, entity_id, changes)
    values (auth.uid(), lower(tg_op), tg_table_name, coalesce(v_new ->> 'id', v_old ->> 'id'), v_changes);
  end if;
  return null;
end $$;

create trigger audit_change after insert or update or delete on public.courts
  for each row execute function private.audit_change();

-- Deja las pistas de la sede como en la lista, en ese orden. Una pista con partidos no se borra.
--   p_courts: [{id, name, is_active}], con id nulo en las nuevas.
create function public.save_club_courts(p_club_id uuid, p_courts jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_name text;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  perform 1 from public.clubs where id = p_club_id for update;
  if not found then
    raise exception 'club_not_available' using errcode = 'P0001';
  end if;

  select c.name into v_name
    from public.courts c
   where c.club_id = p_club_id
     and not exists (select 1 from jsonb_to_recordset(p_courts) as x (id uuid) where x.id = c.id)
     and exists (select 1 from public.matches m where m.court_id = c.id)
   limit 1;
  if found then
    raise exception 'court_in_use' using errcode = 'P0001', detail = v_name;
  end if;

  delete from public.courts c
   where c.club_id = p_club_id
     and not exists (select 1 from jsonb_to_recordset(p_courts) as x (id uuid) where x.id = c.id);
  update public.courts c
     set name = x.name, is_active = x.is_active, sort_order = x.n
    from rows from (jsonb_to_recordset(p_courts) as (id uuid, name text, is_active boolean))
         with ordinality as x (id, name, is_active, n)
   where c.id = x.id and c.club_id = p_club_id;
  insert into public.courts (club_id, name, is_active, sort_order)
  select p_club_id, x.name, x.is_active, x.n
    from rows from (jsonb_to_recordset(p_courts) as (id uuid, name text, is_active boolean))
         with ordinality as x (id, name, is_active, n)
   where x.id is null;
end $$;

-- Para intercambiar dos nombres en la misma operación.
alter table public.courts drop constraint courts_club_id_name_key;
alter table public.courts add constraint courts_club_id_name_key
  unique (club_id, name) deferrable initially immediate;

-- Pone, cambia o quita la hora y la pista de varios partidos.
--   p_changes: [{match_id, scheduled_at, court_id}]
create function public.save_match_schedule(
  p_tournament_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_changes jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_club_id uuid;
  v_updated integer;
begin
  update public.tournaments set schedule_version = schedule_version + 1
   where id = p_tournament_id and schedule_version = p_expected_version
  returning club_id into v_club_id;
  if not found then
    raise exception 'schedule_changed' using errcode = 'P0001';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_changes) as x (match_id uuid, scheduled_at timestamptz, court_id uuid)
      join public.matches m on m.id = x.match_id
     where x.court_id is not null
       and (x.scheduled_at is null
            -- Una pista retirada solo se mantiene donde ya estaba.
            or (x.court_id is distinct from m.court_id and not exists (
                  select 1 from public.courts c
                   where c.id = x.court_id and c.club_id = v_club_id and c.is_active)))
  ) then
    raise exception 'court_not_available' using errcode = 'P0001';
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  select p_actor_id, 'schedule', 'matches', m.id::text, jsonb_build_object(
           'old', jsonb_build_object('scheduled_at', m.scheduled_at, 'court_id', m.court_id),
           'new', jsonb_build_object('scheduled_at', x.scheduled_at, 'court_id', x.court_id))
    from jsonb_to_recordset(p_changes) as x (match_id uuid, scheduled_at timestamptz, court_id uuid)
    join public.matches m on m.id = x.match_id;

  update public.matches m
     set scheduled_at = x.scheduled_at,
         court_id = x.court_id,
         status = case
           when x.scheduled_at is null then 'pending'
           when m.status = 'in_progress' then 'in_progress'
           else 'scheduled' end::public.match_status,
         version = m.version + 1
    from jsonb_to_recordset(p_changes) as x (match_id uuid, scheduled_at timestamptz, court_id uuid),
         public.draws d, public.tournament_categories tc
   where m.id = x.match_id and d.id = m.draw_id and tc.id = d.tournament_category_id
     and tc.tournament_id = p_tournament_id
     and d.status in ('draft', 'published')
     and m.status not in ('finished', 'cancelled');
  get diagnostics v_updated = row_count;
  -- Algún partido se ha jugado, vuelto a sortear o no es de este torneo.
  if v_updated <> jsonb_array_length(p_changes) then
    raise exception 'schedule_changed' using errcode = 'P0001';
  end if;
end $$;

-- Igual que antes, pero el cuadro nuevo hereda las horas y pistas del que sustituye si tiene la misma
-- forma: al repetir el sorteo o cambiar parejas de sitio no hay que volver a escribirlas.
create or replace function public.save_draft_draw(
  p_tournament_category_id uuid,
  p_actor_id uuid,
  p_random_seed text,
  p_rules jsonb,
  p_entries jsonb,
  p_matches jsonb,
  p_action text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_draw_id uuid;
  v_previous jsonb;
begin
  -- El mismo bloqueo que usa cada inscripción: la lista de parejas no cambia hasta terminar.
  perform 1 from public.tournament_categories where id = p_tournament_category_id for update;
  if not found then
    raise exception 'category_not_available' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.draws d
     where d.tournament_category_id = p_tournament_category_id
       and d.status = 'published' and private.has_played_matches(d.id)
  ) then
    raise exception 'draw_has_results' using errcode = 'P0001';
  end if;

  select jsonb_agg(to_jsonb(m)) into v_previous
    from public.matches m
   where m.draw_id = (
     select d.id from public.draws d
      where d.tournament_category_id = p_tournament_category_id and d.status in ('draft', 'published')
      order by d.status = 'draft' desc limit 1
   );

  delete from public.matches m using public.draws d
   where m.draw_id = d.id and d.tournament_category_id = p_tournament_category_id and d.status = 'draft';
  delete from public.draws
   where tournament_category_id = p_tournament_category_id and status = 'draft';

  insert into public.draws (tournament_category_id, random_seed, rules_snapshot)
  values (p_tournament_category_id, p_random_seed, p_rules)
  returning id into v_draw_id;

  insert into public.draw_entries (draw_id, registration_id, position)
  select v_draw_id, x.registration_id, x.position
    from jsonb_to_recordset(p_entries) as x (registration_id uuid, position integer);
  if not private.draw_matches_registrations(v_draw_id) then
    raise exception 'entries_changed' using errcode = 'P0001';
  end if;

  insert into public.matches (id, draw_id, bracket, round, position,
    winner_to_match_id, winner_to_slot, loser_to_match_id, loser_to_slot)
  select x.id, v_draw_id, x.bracket, x.round, x.position,
         x.winner_to_match_id, x.winner_to_slot, x.loser_to_match_id, x.loser_to_slot
    from jsonb_to_recordset(p_matches) as x (
      id uuid, bracket public.bracket_kind, round integer, position integer,
      winner_to_match_id uuid, winner_to_slot smallint, loser_to_match_id uuid, loser_to_slot smallint
    );

  if not exists (
    select 1
      from (select m.bracket, m.round, m.position from public.matches m where m.draw_id = v_draw_id) n
      full join jsonb_to_recordset(coalesce(v_previous, '[]'))
             as p (bracket public.bracket_kind, round integer, position integer)
        on p.bracket = n.bracket and p.round = n.round and p.position = n.position
     where n.round is null or p.round is null
  ) then
    update public.matches m set scheduled_at = p.scheduled_at, court_id = p.court_id
      from jsonb_to_recordset(v_previous) as p (
        bracket public.bracket_kind, round integer, position integer,
        scheduled_at timestamptz, court_id uuid)
     where m.draw_id = v_draw_id and p.bracket = m.bracket and p.round = m.round
       and p.position = m.position;
  end if;

  perform private.write_matches(v_draw_id, p_matches);
  -- Con pases sin rival, un hueco que antes se jugaba puede no jugarse ahora.
  update public.matches set scheduled_at = null, court_id = null
   where draw_id = v_draw_id and status in ('finished', 'cancelled');

  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  values (p_actor_id, p_action, 'draws', v_draw_id::text,
    jsonb_build_object('tournament_category_id', p_tournament_category_id,
      'random_seed', p_random_seed, 'entries', p_entries));
  return v_draw_id;
end $$;

revoke all on function public.save_club_courts(uuid, jsonb) from public, anon;
grant execute on function public.save_club_courts(uuid, jsonb) to authenticated;
revoke all on function public.save_match_schedule(uuid, integer, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_match_schedule(uuid, integer, uuid, jsonb) to service_role;
