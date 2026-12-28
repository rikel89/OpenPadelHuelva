-- Inscripción por parejas desde la web pública: reserva temporal de plaza a la espera del pago.

-- Abre la página de la reserva sin necesidad de cuenta. No es el id porque ese puede ser público.
alter table public.registrations
  add column access_token uuid not null unique default gen_random_uuid();

-- Compara nombres sin distinguir mayúsculas, tildes ni espacios repetidos.
create function private.comparable_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(btrim(translate(lower(p_name), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc')), '\s+', ' ', 'g')
$$;

-- Inscribe a una pareja y le reserva plaza. Todo ocurre en una transacción.
--   p_players:  [{first_name, last_name, email, phone, birth_date, display_name}], primero quien inscribe.
--   p_consents: [{kind, document_version}], aceptados por quien inscribe para ambos.
-- Devuelve el access_token. Repetir la misma petición devuelve el mismo.
create function public.create_pair_registration(
  p_tournament_category_id uuid,
  p_idempotency_key uuid,
  p_expected_price_cents integer,
  p_players jsonb,
  p_consents jsonb,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tournament public.tournaments;
  v_category public.tournament_categories;
  v_existing public.registrations;
  v_multiple boolean;
  v_available integer;
  v_email text;
  v_player jsonb;
  v_profile public.player_private;
  v_slot smallint;
  v_player_ids uuid[] := '{}';
  v_reviews boolean[] := '{}';
  v_free boolean;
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

  -- Las reservas caducadas ya no ocupan plaza, pero seguirían bloqueando a sus jugadores.
  update public.registrations
     set status = 'cancelled', closed_at = now(), close_reason = 'hold_expired'
   where tournament_category_id = p_tournament_category_id
     and status = 'pending_payment' and hold_expires_at <= now();

  -- El mismo correo puede llegar a la vez desde otro torneo. El orden evita bloqueos cruzados.
  for v_email in
    select distinct value ->> 'email' as email from jsonb_array_elements(p_players) order by email
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_email, 0));
  end loop;

  -- Una regla sin decidir no se da por permitida.
  v_multiple := coalesce(
    (v_category.rules ->> 'allowMultipleCategories')::boolean,
    (v_tournament.rules ->> 'allowMultipleCategories')::boolean,
    false);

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
      if not v_multiple and exists (
        select 1
          from public.registration_players rp
          join public.registrations r on r.id = rp.registration_id
          join public.tournament_categories tc on tc.id = r.tournament_category_id
         where tc.tournament_id = v_tournament.id
           and rp.player_id = v_profile.player_id and rp.replaced_at is null
           and private.occupies_place(r.status, r.hold_expires_at)
      ) then
        raise exception 'player_in_other_category' using errcode = 'P0001';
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

  -- Sin importe no hay pago que esperar.
  v_free := v_category.price_cents = 0;
  insert into public.registrations
    (tournament_category_id, status, source, price_cents, hold_expires_at, confirmed_at, idempotency_key, notes)
  values (p_tournament_category_id,
    case when v_free then 'confirmed' else 'pending_payment' end::public.registration_status,
    'online', v_category.price_cents,
    case when not v_free then now() + make_interval(mins => v_tournament.hold_minutes) end,
    case when v_free then now() end,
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

-- Solo el servidor de la aplicación, que antes valida los datos, puede inscribir.
revoke all on function private.comparable_name(text) from public;
revoke all on function public.create_pair_registration(uuid, uuid, integer, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.create_pair_registration(uuid, uuid, integer, jsonb, jsonb, text)
  to service_role;

-- Si los datos enviados no coinciden con el perfil, se muestra el nombre que se escribió hasta que
-- lo revise la organización. Con el del perfil, bastaría inscribir un correo ajeno para saber de quién es.
create or replace function public.visible_pairs(p_tournament_id uuid)
returns table (
  registration_id uuid, tournament_category_id uuid, player_one text, player_two text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.tournament_category_id,
         case when s1.needs_review and not private.is_admin()
              then s1.submitted ->> 'display_name' else p1.display_name end,
         case when s2.needs_review and not private.is_admin()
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
       private.is_admin()
       or private.is_member(r.id)
       or (t.status <> 'draft' and r.status = 'confirmed'
           and (t.pairs_public is true or private.is_participant(t.id)))
       or exists (
         select 1 from public.draw_entries de
          where de.registration_id = r.id and private.can_view_draw(de.draw_id)
       )
     )
$$;
