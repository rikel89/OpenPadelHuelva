-- Correos a los jugadores. La base de datos decide a quién avisar y lo deja en una cola dentro de la
-- misma transacción que el cambio: si el cambio se guarda, el aviso no se pierde. El servidor
-- (src/modules/notifications) redacta los mensajes y los envía.

create type public.email_kind as enum (
  'registration_confirmed', 'registration_cancelled', 'draw_published',
  'match_scheduled', 'match_changed', 'match_unscheduled', 'match_removed',
  'tournament_cancelled', 'tournament_reactivated');
create type public.email_status as enum ('pending', 'sending', 'sent', 'failed', 'skipped');

create table public.email_messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  kind public.email_kind not null,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  registration_id uuid references public.registrations (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  -- Hora y pista que se comunican. Sirven para no repetir un aviso y para saber qué ha cambiado.
  match_id uuid references public.matches (id) on delete set null,
  match_at timestamptz,
  match_court_id uuid references public.courts (id) on delete set null,
  -- Lo necesario para redactarlo, sin datos de contacto: la dirección se lee al enviar.
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  status public.email_status not null default 'pending',
  attempts integer not null default 0,
  -- Mientras se envía, hasta cuándo se espera antes de darlo por interrumpido.
  next_attempt_at timestamptz not null default now(),
  -- Pasado este momento ya no sirve de nada y no se envía.
  expires_at timestamptz not null,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_messages_queue_idx on public.email_messages (next_attempt_at)
  where status in ('pending', 'sending');
create index email_messages_tournament_idx on public.email_messages (tournament_id, seq desc);
create index email_messages_match_idx on public.email_messages (match_id, player_id);
create index email_messages_registration_idx on public.email_messages (registration_id);
create index email_messages_player_idx on public.email_messages (player_id);
create index email_messages_court_idx on public.email_messages (match_court_id);

alter table public.email_messages enable row level security;
grant select on public.email_messages to authenticated;
grant all on public.email_messages to service_role;
create policy "lectura de administracion" on public.email_messages for select
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Contenido
-- ---------------------------------------------------------------------------

-- El nombre que ven los demás. Con datos por revisar, el que se escribió: el del perfil diría de quién
-- es el correo (igual que en visible_pairs).
create function private.shown_name(p_registration_id uuid, p_slot smallint) returns text
language sql stable set search_path = '' as $$
  select case when s.needs_review then s.submitted ->> 'display_name' else p.display_name end
    from public.registration_players rp
    join public.players p on p.id = rp.player_id
    left join public.registration_submissions s
      on s.registration_id = rp.registration_id and s.slot = rp.slot
   where rp.registration_id = p_registration_id and rp.slot = p_slot and rp.replaced_at is null
$$;

create function private.email_tournament(p_tournament_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('tournament', jsonb_build_object(
           'name', t.name, 'slug', t.slug, 'starts_on', t.starts_on, 'ends_on', t.ends_on,
           'club', c.name, 'city', c.city))
    from public.tournaments t left join public.clubs c on c.id = t.club_id
   where t.id = p_tournament_id
$$;

create function private.email_registration(p_registration_id uuid, p_slot smallint) returns jsonb
language sql stable set search_path = '' as $$
  select private.email_tournament(tc.tournament_id) || jsonb_build_object(
           'category', c.name, 'reference', r.reference, 'price_cents', r.price_cents,
           'partner', private.shown_name(r.id, (3 - p_slot)::smallint))
    from public.registrations r
    join public.tournament_categories tc on tc.id = r.tournament_category_id
    join public.categories c on c.id = tc.category_id
   where r.id = p_registration_id
$$;

create function private.email_match(p_match_id uuid, p_registration_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
           'bracket', m.bracket, 'round', m.round, 'position', m.position,
           'total_rounds', (select max(o.round) from public.matches o
                             where o.draw_id = m.draw_id and o.bracket = m.bracket),
           'at', m.scheduled_at, 'court', c.name,
           'rival', private.shown_name(x.rival, 1::smallint) || ' / ' || private.shown_name(x.rival, 2::smallint))
    from public.matches m
    cross join lateral (
      select case when m.registration_a_id = p_registration_id then m.registration_b_id
                  when m.registration_b_id = p_registration_id then m.registration_a_id end as rival
    ) x
    left join public.courts c on c.id = m.court_id
   where m.id = p_match_id
$$;

-- Solo se avisa de torneos a la vista y que no han terminado.
create function private.is_running_tournament(p_tournament_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.tournaments t
     where t.id = p_tournament_id and t.status in ('published', 'in_progress')
       and t.ends_on >= (now() at time zone 'Europe/Madrid')::date
  )
$$;

-- ---------------------------------------------------------------------------
-- Inscripciones
-- ---------------------------------------------------------------------------
create function private.email_registration_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.email_kind;
begin
  if new.status = 'confirmed' then
    v_kind := 'registration_confirmed';
  elsif tg_op = 'UPDATE' and old.status = 'confirmed' then
    v_kind := 'registration_cancelled';
  else
    return null;
  end if;
  insert into public.email_messages (kind, tournament_id, registration_id, player_id, payload, expires_at)
  select v_kind, tc.tournament_id, new.id, rp.player_id,
         private.email_registration(new.id, rp.slot), now() + interval '3 days'
    from public.registration_players rp
    join public.tournament_categories tc on tc.id = rp.tournament_category_id
   where rp.registration_id = new.id and rp.replaced_at is null
     and private.is_running_tournament(tc.tournament_id)
   order by rp.slot;
  return null;
end $$;

-- Al cerrar la transacción, cuando ya están guardados los dos integrantes.
create constraint trigger email_registration_created
  after insert on public.registrations deferrable initially deferred
  for each row execute function private.email_registration_change();
create constraint trigger email_registration_changed
  after update of status on public.registrations deferrable initially deferred
  for each row when (old.status is distinct from new.status)
  execute function private.email_registration_change();

-- ---------------------------------------------------------------------------
-- Cuadros y partidos
-- ---------------------------------------------------------------------------
create function private.email_draw_published() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_messages (kind, tournament_id, registration_id, player_id,
    match_id, match_at, match_court_id, payload, expires_at)
  select 'draw_published', tc.tournament_id, rp.registration_id, rp.player_id,
         m.id, m.scheduled_at, m.court_id,
         private.email_registration(rp.registration_id, rp.slot) || jsonb_build_object(
           'category_slug', c.slug,
           'match', private.email_match(m.id, rp.registration_id),
           'replaces', exists (select 1 from public.draws o
             where o.tournament_category_id = tc.id and o.status = 'superseded')),
         now() + interval '3 days'
    from public.draw_entries de
    join public.registration_players rp
      on rp.registration_id = de.registration_id and rp.replaced_at is null
    join public.tournament_categories tc on tc.id = new.tournament_category_id
    join public.categories c on c.id = tc.category_id
    -- El primer partido de la pareja, que con un pase sin rival no es el de la primera ronda.
    left join lateral (
      select x.id, x.scheduled_at, x.court_id from public.matches x
       where x.draw_id = new.id and x.status not in ('finished', 'cancelled')
         and de.registration_id in (x.registration_a_id, x.registration_b_id)
       order by x.round limit 1
    ) m on true
   where de.draw_id = new.id and private.is_running_tournament(tc.tournament_id)
   order by de.position, rp.slot;

  -- Lo que quedara por enviar del cuadro anterior ya no vale.
  update public.email_messages e set status = 'skipped'
    from public.matches m join public.draws d on d.id = m.draw_id
   where e.match_id = m.id and d.tournament_category_id = new.tournament_category_id
     and d.status = 'superseded' and e.status in ('pending', 'failed');
  return null;
end $$;

create trigger email_draw_published
  after update of status on public.draws
  for each row when (new.status = 'published' and old.status <> 'published')
  execute function private.email_draw_published();

-- Compara la hora y la pista de un partido con lo último que se dijo a cada jugador y avisa solo de la
-- diferencia. Llamarla de más no repite correos.
create function private.email_match_change() returns trigger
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

create constraint trigger email_match_change
  after update on public.matches deferrable initially deferred
  for each row when (
    (old.scheduled_at, old.court_id, old.registration_a_id, old.registration_b_id, old.status)
      is distinct from
    (new.scheduled_at, new.court_id, new.registration_a_id, new.registration_b_id, new.status))
  execute function private.email_match_change();

-- ---------------------------------------------------------------------------
-- Torneo cancelado, o reactivado después de haber avisado
-- ---------------------------------------------------------------------------
create function private.email_tournament_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ends_on < (now() at time zone 'Europe/Madrid')::date then
    return null;
  end if;
  if new.status = 'cancelled' then
    update public.email_messages set status = 'skipped'
     where tournament_id = new.id and status in ('pending', 'failed')
       and kind not in ('registration_confirmed', 'registration_cancelled');
    insert into public.email_messages (kind, tournament_id, player_id, payload, expires_at)
    select distinct 'tournament_cancelled'::public.email_kind, new.id, rp.player_id,
           private.email_tournament(new.id), now() + interval '3 days'
      from public.registration_players rp
      join public.registrations r on r.id = rp.registration_id
      join public.tournament_categories tc on tc.id = r.tournament_category_id
     where tc.tournament_id = new.id and r.status = 'confirmed' and rp.replaced_at is null;
  elsif old.status = 'cancelled' and new.status = 'published' then
    update public.email_messages set status = 'skipped'
     where tournament_id = new.id and status in ('pending', 'failed') and kind = 'tournament_cancelled';
    insert into public.email_messages (kind, tournament_id, player_id, payload, expires_at)
    select 'tournament_reactivated', new.id, last.player_id,
           private.email_tournament(new.id), now() + interval '3 days'
      from (
        select distinct on (e.player_id) e.player_id, e.kind
          from public.email_messages e
         where e.tournament_id = new.id and e.status in ('pending', 'sending', 'sent')
           and e.kind in ('tournament_cancelled', 'tournament_reactivated')
         order by e.player_id, e.seq desc
      ) last
     where last.kind = 'tournament_cancelled';
  end if;
  return null;
end $$;

create trigger email_tournament_status
  after update of status on public.tournaments
  for each row when (old.status is distinct from new.status)
  execute function private.email_tournament_status();

-- ---------------------------------------------------------------------------
-- Envío: solo el servidor
-- ---------------------------------------------------------------------------

-- Reserva el siguiente mensaje, si hay. Dos envíos a la vez no cogen el mismo.
create function public.claim_email()
returns table (id uuid, kind public.email_kind, payload jsonb, email text, first_name text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.email_messages e
     set status = case when e.expires_at <= now() then 'skipped' else 'failed' end::public.email_status
   where e.status in ('pending', 'sending') and e.next_attempt_at <= now()
     and (e.expires_at <= now() or e.attempts >= 6);

  return query
    with claimed as (
      update public.email_messages e
         set status = 'sending', attempts = e.attempts + 1, next_attempt_at = now() + interval '5 minutes'
       where e.id in (
         select q.id from public.email_messages q
          where q.status in ('pending', 'sending') and q.next_attempt_at <= now()
          order by q.seq limit 1
            for update skip locked)
      returning e.id, e.kind, e.payload, e.player_id
    )
    select c.id, c.kind, c.payload, pp.email, pp.first_name
      from claimed c join public.player_private pp on pp.player_id = c.player_id;
end $$;

-- p_result: sent | retry | failed. Un fallo pasajero se reintenta cada vez más tarde.
create function public.finish_email(p_id uuid, p_result text, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.email_messages
     set status = case p_result
           when 'sent' then 'sent'
           when 'retry' then case when attempts >= 6 then 'failed' else 'pending' end
           else 'failed' end::public.email_status,
         sent_at = case when p_result = 'sent' then now() end,
         last_error = p_error,
         next_attempt_at = now() + interval '1 minute' * power(3, attempts - 1)
   where id = p_id and status = 'sending'
$$;

-- El panel vuelve a poner en cola lo que falló y adelanta lo que estaba esperando.
create function public.retry_emails(p_tournament_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  update public.email_messages
     set status = 'pending', attempts = 0, next_attempt_at = now()
   where tournament_id = p_tournament_id and status in ('pending', 'failed') and expires_at > now();
end $$;

revoke all on function
  private.shown_name(uuid, smallint), private.email_tournament(uuid),
  private.email_registration(uuid, smallint), private.email_match(uuid, uuid),
  private.is_running_tournament(uuid), private.email_registration_change(),
  private.email_draw_published(), private.email_match_change(), private.email_tournament_status()
  from public;
revoke all on function public.claim_email(), public.finish_email(uuid, text, text),
  public.retry_emails(uuid) from public, anon, authenticated;
grant execute on function public.claim_email(), public.finish_email(uuid, text, text) to service_role;
grant execute on function public.retry_emails(uuid) to authenticated;
