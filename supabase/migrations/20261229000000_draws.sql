-- Sorteos, cuadros y resultados. El motor (src/modules/competition) calcula; estas funciones
-- guardan el resultado entero o nada, y solo las puede llamar el servidor.

-- La empresa ha decidido que los cuadros son públicos (28/12/2026).
update public.tournaments set draws_public = true where draws_public is null;
alter table public.tournaments
  alter column draws_public set default true,
  alter column draws_public set not null;

-- Cambia con cada resultado: dos personas anotando a la vez no se pisan.
alter table public.draws add column version integer not null default 1;

-- Falso si quien se retira o no se presenta no sigue en consolación.
alter table public.matches add column loser_continues boolean not null default true;

-- Un solo borrador por categoría: repetir el sorteo sustituye al anterior.
create unique index draws_one_draft_key
  on public.draws (tournament_category_id) where status = 'draft';

-- ¿Son estas las parejas confirmadas de la categoría, ni una más ni una menos?
create function private.draw_matches_registrations(p_draw_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select not exists (
    select 1
      from (select de.registration_id from public.draw_entries de where de.draw_id = p_draw_id) e
      full join (
        select r.id
          from public.registrations r
          join public.draws d on d.tournament_category_id = r.tournament_category_id
         where d.id = p_draw_id and r.status = 'confirmed'
      ) c on c.id = e.registration_id
     where c.id is null or e.registration_id is null
  )
$$;

create function private.has_played_matches(p_draw_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.matches
     where draw_id = p_draw_id and status = 'finished' and outcome <> 'bye'
  )
$$;

-- Guarda parejas, ganador, estado y sets de cada partido recibido.
--   p_matches: [{id, registration_a_id, registration_b_id, winner_id, state, outcome, loser_continues, sets}]
--   state: pending | finished | void
create function private.write_matches(p_draw_id uuid, p_matches jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  update public.matches m
     set registration_a_id = x.registration_a_id,
         registration_b_id = x.registration_b_id,
         winner_id = x.winner_id,
         outcome = x.outcome,
         loser_continues = coalesce(x.loser_continues, true),
         status = case x.state
           when 'finished' then 'finished'
           when 'void' then 'cancelled'
           else case
             when m.status in ('in_progress', 'postponed') then m.status::text
             when m.scheduled_at is not null then 'scheduled'
             else 'pending' end
           end::public.match_status,
         version = m.version + 1
    from jsonb_to_recordset(p_matches) as x (
      id uuid, registration_a_id uuid, registration_b_id uuid, winner_id uuid,
      state text, outcome public.match_outcome, loser_continues boolean
    )
   where m.id = x.id and m.draw_id = p_draw_id;

  delete from public.match_sets s
   using jsonb_to_recordset(p_matches) as x (id uuid), public.matches m
   where s.match_id = x.id and m.id = x.id and m.draw_id = p_draw_id;

  insert into public.match_sets (match_id, set_number, games_a, games_b)
  select m.id, s.ordinality, (s.value ->> 'a')::smallint, (s.value ->> 'b')::smallint
    from jsonb_to_recordset(p_matches) as x (id uuid, sets jsonb)
    join public.matches m on m.id = x.id and m.draw_id = p_draw_id
    cross join lateral jsonb_array_elements(coalesce(x.sets, '[]')) with ordinality as s;
end $$;

-- Crea el borrador de una categoría, en lugar del que hubiera.
--   p_entries: [{registration_id, position}]
--   p_matches: como en write_matches, más {bracket, round, position, winner_to_match_id, winner_to_slot,
--              loser_to_match_id, loser_to_slot}
create function public.save_draft_draw(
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
  perform private.write_matches(v_draw_id, p_matches);

  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  values (p_actor_id, p_action, 'draws', v_draw_id::text,
    jsonb_build_object('tournament_category_id', p_tournament_category_id,
      'random_seed', p_random_seed, 'entries', p_entries));
  return v_draw_id;
end $$;

create function public.discard_draft_draw(p_draw_id uuid, p_actor_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.draws where id = p_draw_id and status = 'draft' for update;
  if not found then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  delete from public.matches where draw_id = p_draw_id;
  delete from public.draws where id = p_draw_id;
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (p_actor_id, 'discard', 'draws', p_draw_id::text);
end $$;

-- Publica el borrador y cierra la inscripción de la categoría: quien llegara después no tendría sitio.
create function public.publish_draw(p_draw_id uuid, p_actor_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_category_id uuid;
begin
  select tc.id into v_category_id
    from public.tournament_categories tc
    join public.draws d on d.tournament_category_id = tc.id
   where d.id = p_draw_id
     for update of tc;
  if not found or not exists (select 1 from public.draws where id = p_draw_id and status = 'draft') then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.tournaments t join public.tournament_categories tc on tc.tournament_id = t.id
     where tc.id = v_category_id and t.status in ('published', 'in_progress')
  ) then
    raise exception 'tournament_not_public' using errcode = 'P0001';
  end if;
  if not private.draw_matches_registrations(p_draw_id) then
    raise exception 'entries_changed' using errcode = 'P0001';
  end if;

  -- El bloqueo de la fila hace esperar a quien esté anotando un resultado en el cuadro anterior.
  perform 1 from public.draws
    where tournament_category_id = v_category_id and status = 'published' for update;
  if exists (
    select 1 from public.draws d
     where d.tournament_category_id = v_category_id and d.status = 'published'
       and private.has_played_matches(d.id)
  ) then
    raise exception 'draw_has_results' using errcode = 'P0001';
  end if;

  update public.draws set status = 'superseded'
   where tournament_category_id = v_category_id and status = 'published';
  update public.draws set status = 'published', published_at = now() where id = p_draw_id;
  update public.tournament_categories set is_open = false where id = v_category_id and is_open;
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (p_actor_id, 'publish', 'draws', p_draw_id::text);
end $$;

-- Guarda un resultado y todo lo que cambia en el cuadro. Falla si alguien lo cambió mientras tanto.
create function public.save_match_result(
  p_draw_id uuid,
  p_expected_version integer,
  p_actor_id uuid,
  p_match_id uuid,
  p_matches jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_before jsonb;
begin
  update public.draws set version = version + 1
   where id = p_draw_id and status = 'published' and version = p_expected_version;
  if not found then
    raise exception 'draw_changed' using errcode = 'P0001';
  end if;

  -- Lo que se sustituye queda en el registro, también en los partidos afectados por una corrección.
  select jsonb_agg(jsonb_build_object('match_id', m.id, 'winner_id', m.winner_id, 'outcome', m.outcome,
           'sets', (select jsonb_agg(jsonb_build_array(s.games_a, s.games_b) order by s.set_number)
                      from public.match_sets s where s.match_id = m.id)))
    into v_before
    from public.matches m
    join jsonb_to_recordset(p_matches) as x (id uuid) on x.id = m.id
   where m.draw_id = p_draw_id and m.status = 'finished' and m.outcome <> 'bye';

  perform private.write_matches(p_draw_id, p_matches);
  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  values (p_actor_id, 'result', 'matches', p_match_id::text,
    jsonb_build_object('old', v_before, 'new', p_matches));
end $$;

revoke all on function private.draw_matches_registrations(uuid), private.has_played_matches(uuid),
  private.write_matches(uuid, jsonb) from public;
revoke all on function
  public.save_draft_draw(uuid, uuid, text, jsonb, jsonb, jsonb, text),
  public.discard_draft_draw(uuid, uuid),
  public.publish_draw(uuid, uuid),
  public.save_match_result(uuid, integer, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function
  public.save_draft_draw(uuid, uuid, text, jsonb, jsonb, jsonb, text),
  public.discard_draft_draw(uuid, uuid),
  public.publish_draw(uuid, uuid),
  public.save_match_result(uuid, integer, uuid, uuid, jsonb) to service_role;
