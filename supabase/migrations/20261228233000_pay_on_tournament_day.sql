-- La inscripción se confirma al enviarla y se cobra el día del torneo (decisión de la empresa, 28/12/2026).
-- `pending_payment` y `hold_expires_at` se conservan por si se retoma el pago en línea.

-- Las reservas vigentes pasan a confirmadas y las caducadas se cierran: ya no hay pago que esperar.
update public.registrations
   set status = 'cancelled', closed_at = now(), close_reason = 'hold_expired'
 where status = 'pending_payment' and hold_expires_at <= now();
update public.registrations
   set status = 'confirmed', confirmed_at = now(), hold_expires_at = null
 where status = 'pending_payment';
delete from public.payments where status = 'pending';

-- Un solo cobro vigente por inscripción, aunque dos personas lo anoten a la vez.
create unique index payments_one_succeeded_key
  on public.payments (registration_id) where status = 'succeeded';

-- El tope de categorías sustituye a la regla de sí o no.
update public.tournaments set rules = rules - 'allowMultipleCategories'
 where rules ? 'allowMultipleCategories';
update public.tournament_categories set rules = rules - 'allowMultipleCategories'
 where rules ? 'allowMultipleCategories';

drop function public.create_pair_registration(uuid, uuid, integer, jsonb, jsonb, text);

-- Inscribe a una pareja y confirma su plaza. Todo ocurre en una transacción.
--   p_players:  [{first_name, last_name, email, phone, birth_date, display_name}], primero quien inscribe.
--   p_consents: [{kind, document_version}], aceptados por quien inscribe para ambos.
--   p_max_categories: en cuántas categorías del torneo puede estar cada jugador, según sus reglas.
-- Devuelve el access_token. Repetir la misma petición devuelve el mismo.
create function public.create_pair_registration(
  p_tournament_category_id uuid,
  p_idempotency_key uuid,
  p_expected_price_cents integer,
  p_players jsonb,
  p_consents jsonb,
  p_max_categories integer,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tournament public.tournaments;
  v_category public.tournament_categories;
  v_existing public.registrations;
  v_available integer;
  v_email text;
  v_player jsonb;
  v_profile public.player_private;
  v_slot smallint;
  v_player_ids uuid[] := '{}';
  v_reviews boolean[] := '{}';
  v_registration_id uuid;
  v_token uuid;
begin
  if jsonb_typeof(p_players) <> 'array' or jsonb_array_length(p_players) <> 2 then
    raise exception 'pair_requires_two_players' using errcode = 'P0001';
  end if;

  -- Las altas de un mismo torneo van de una en una: así un jugador tampoco puede entrar a la vez
  -- en dos categorías. El estado, el plazo y el precio ya no cambian hasta terminar.
  select t.* into v_tournament
    from public.tournaments t
    join public.tournament_categories tc on tc.tournament_id = t.id
   where tc.id = p_tournament_category_id
     for no key update of t;
  if not found then
    raise exception 'category_not_available' using errcode = 'P0001';
  end if;
  select * into v_category
    from public.tournament_categories where id = p_tournament_category_id for update;

  select * into v_existing from public.registrations where idempotency_key = p_idempotency_key;
  if found then
    if private.occupies_place(v_existing.status, v_existing.hold_expires_at)
       and v_existing.tournament_category_id = p_tournament_category_id
       and (select jsonb_agg(s.submitted order by s.slot)
              from public.registration_submissions s
             where s.registration_id = v_existing.id) = p_players then
      return v_existing.access_token;
    end if;
    -- Formulario recuperado con el botón "atrás" y enviado con otros datos.
    raise exception 'idempotency_key_reused' using errcode = 'P0001';
  end if;

  if v_tournament.status <> 'published'
     or v_tournament.registration_opens_at is null or v_tournament.registration_closes_at is null
     or now() < v_tournament.registration_opens_at or now() >= v_tournament.registration_closes_at then
    raise exception 'registration_closed' using errcode = 'P0001';
  end if;
  if not v_category.is_open then
    raise exception 'category_not_available' using errcode = 'P0001';
  end if;
  if v_category.price_cents <> p_expected_price_cents then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;

  -- El mismo correo puede llegar a la vez desde otro torneo. El orden evita bloqueos cruzados.
  for v_email in
    select distinct value ->> 'email' as email from jsonb_array_elements(p_players) order by email
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_email, 0));
  end loop;

  for v_slot in 1 .. 2 loop
    v_player := p_players -> (v_slot - 1);
    select * into v_profile from public.player_private where email = v_player ->> 'email';
    if found then
      if exists (
        select 1 from public.registration_players rp
         where rp.tournament_category_id = p_tournament_category_id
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
      -- Se reutiliza el perfil sin modificarlo. Si los datos difieren, lo revisa la organización.
      v_reviews := v_reviews || (
        private.comparable_name(v_profile.first_name || ' ' || v_profile.last_name)
          <> private.comparable_name((v_player ->> 'first_name') || ' ' || (v_player ->> 'last_name'))
        or v_profile.phone <> v_player ->> 'phone'
        or v_profile.birth_date <> (v_player ->> 'birth_date')::date);
    else
      insert into public.players (display_name) values (v_player ->> 'display_name')
        returning id into v_profile.player_id;
      insert into public.player_private (player_id, first_name, last_name, email, phone, birth_date)
      values (v_profile.player_id, v_player ->> 'first_name', v_player ->> 'last_name',
        v_player ->> 'email', v_player ->> 'phone', (v_player ->> 'birth_date')::date);
      v_reviews := v_reviews || false;
    end if;
    v_player_ids := v_player_ids || v_profile.player_id;
  end loop;

  select v_category.capacity - count(*) into v_available
    from public.registrations r
   where r.tournament_category_id = p_tournament_category_id
     and private.occupies_place(r.status, r.hold_expires_at);
  if v_available <= 0 then
    raise exception 'category_full' using errcode = 'P0001';
  end if;

  insert into public.registrations
    (tournament_category_id, status, source, price_cents, confirmed_at, idempotency_key, notes)
  values (p_tournament_category_id, 'confirmed', 'online', v_category.price_cents, now(),
    p_idempotency_key, nullif(btrim(p_notes), ''))
  returning id, access_token into v_registration_id, v_token;

  for v_slot in 1 .. 2 loop
    insert into public.registration_players (registration_id, tournament_category_id, player_id, slot)
    values (v_registration_id, p_tournament_category_id, v_player_ids[v_slot], v_slot);
    insert into public.registration_submissions (registration_id, slot, submitted, needs_review)
    values (v_registration_id, v_slot, p_players -> (v_slot - 1), v_reviews[v_slot]);
    insert into public.registration_consents
      (registration_id, player_id, kind, document_version, accepted_in_person)
    select v_registration_id, v_player_ids[v_slot], c.kind, c.document_version, v_slot = 1
      from jsonb_to_recordset(p_consents) as c (kind public.consent_kind, document_version text);
  end loop;

  return v_token;
end $$;

revoke all on function public.create_pair_registration(uuid, uuid, integer, jsonb, jsonb, integer, text)
  from public, anon, authenticated;
grant execute on function public.create_pair_registration(uuid, uuid, integer, jsonb, jsonb, integer, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- Operaciones del panel sobre una inscripción. Quedan anotadas en `audit_log`.
-- ---------------------------------------------------------------------------

-- Bloquea la inscripción confirmada para que dos personas del panel no actúen a la vez sobre ella.
create function private.lock_registration_as_admin(p_registration_id uuid) returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_registration public.registrations;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- La categoría va antes, en el mismo orden que las altas y los sorteos: así no se bloquean entre sí
  -- y una pareja no puede cancelarse mientras se sortea.
  perform 1 from public.tournament_categories tc
    join public.registrations r on r.tournament_category_id = tc.id
   where r.id = p_registration_id
     for update of tc;
  select * into v_registration from public.registrations where id = p_registration_id for update;
  if not found or v_registration.status <> 'confirmed' then
    raise exception 'registration_not_confirmed' using errcode = 'P0001';
  end if;
  return v_registration;
end $$;

-- Anota que la pareja ha pagado su inscripción completa. Repetirlo no cobra dos veces.
create function public.record_registration_payment(p_registration_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_registration public.registrations := private.lock_registration_as_admin(p_registration_id);
begin
  if v_registration.price_cents = 0 or exists (
    select 1 from public.payments where registration_id = p_registration_id and status = 'succeeded'
  ) then
    return;
  end if;
  insert into public.payments (registration_id, method, status, amount_cents, recorded_by, paid_at)
  values (p_registration_id, 'manual', 'succeeded', v_registration.price_cents, auth.uid(), now());
  insert into public.audit_log (actor_id, action, entity, entity_id, changes)
  values (auth.uid(), 'payment_recorded', 'registrations', p_registration_id::text,
    jsonb_build_object('amount_cents', v_registration.price_cents));
end $$;

-- Quita un cobro anotado por error, o cuyo dinero ya se ha devuelto en mano.
create function public.undo_registration_payment(p_registration_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_amount integer;
begin
  perform private.lock_registration_as_admin(p_registration_id);
  delete from public.payments
   where registration_id = p_registration_id and method = 'manual' and status = 'succeeded'
  returning amount_cents into v_amount;
  if found then
    insert into public.audit_log (actor_id, action, entity, entity_id, changes)
    values (auth.uid(), 'payment_undone', 'registrations', p_registration_id::text,
      jsonb_build_object('amount_cents', v_amount));
  end if;
end $$;

-- Cancela la inscripción y deja libre su plaza. El histórico se conserva.
create function public.cancel_registration(p_registration_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_registration_as_admin(p_registration_id);
  if exists (
    select 1 from public.payments where registration_id = p_registration_id and status = 'succeeded'
  ) then
    raise exception 'registration_paid' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.draw_entries de join public.draws d on d.id = de.draw_id
     where de.registration_id = p_registration_id and d.status <> 'superseded'
  ) then
    raise exception 'registration_in_draw' using errcode = 'P0001';
  end if;
  update public.registrations
     set status = 'cancelled', closed_at = now(), close_reason = 'organization'
   where id = p_registration_id;
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (auth.uid(), 'cancelled', 'registrations', p_registration_id::text);
end $$;

revoke all on function private.lock_registration_as_admin(uuid) from public;
revoke all on function public.record_registration_payment(uuid),
  public.undo_registration_payment(uuid), public.cancel_registration(uuid) from public, anon;
grant execute on function public.record_registration_payment(uuid),
  public.undo_registration_payment(uuid), public.cancel_registration(uuid) to authenticated;
