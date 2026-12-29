-- Duplicar un torneo y corregir los datos de un jugador desde el panel.

-- Crea un borrador con la configuración de otro torneo: sede, textos, reglas, categorías, plazas, precios,
-- premios y patrocinadores. No copia el cartel, que lleva las fechas, ni inscripciones, cuadros u horarios.
-- Las categorías retiradas del catálogo se quedan fuera, junto con sus premios.
create function public.duplicate_tournament(
  p_source_id uuid,
  p_name text,
  p_slug text,
  p_starts_on date,
  p_ends_on date,
  p_opens_at timestamptz default null,
  p_closes_at timestamptz default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  insert into public.tournaments (slug, name, starts_on, ends_on, registration_opens_at, registration_closes_at,
    description, regulations, club_id, hold_minutes, rules, pairs_public, draws_public)
  select p_slug, p_name, p_starts_on, p_ends_on, p_opens_at, p_closes_at,
         t.description, t.regulations, t.club_id, t.hold_minutes, t.rules, t.pairs_public, t.draws_public
    from public.tournaments t where t.id = p_source_id
  returning id into v_id;
  if v_id is null then
    raise exception 'tournament_not_found' using errcode = 'P0001';
  end if;

  -- Todas vuelven a admitir parejas: publicar un cuadro las había cerrado en el original.
  insert into public.tournament_categories (tournament_id, category_id, capacity, price_cents, rules)
  select v_id, tc.category_id, tc.capacity, tc.price_cents, tc.rules
    from public.tournament_categories tc
    join public.categories c on c.id = tc.category_id
   where tc.tournament_id = p_source_id and c.is_active;

  insert into public.tournament_prizes
    (tournament_id, tournament_category_id, bracket, title, description, sort_order)
  select v_id, copy.id, p.bracket, p.title, p.description, p.sort_order
    from public.tournament_prizes p
    left join public.tournament_categories original on original.id = p.tournament_category_id
    left join public.tournament_categories copy
      on copy.tournament_id = v_id and copy.category_id = original.category_id
   where p.tournament_id = p_source_id
     and (p.tournament_category_id is null or copy.id is not null);

  insert into public.tournament_sponsors (tournament_id, sponsor_id, sort_order)
  select v_id, s.sponsor_id, s.sort_order
    from public.tournament_sponsors s where s.tournament_id = p_source_id;

  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Datos de un jugador. El registro de cambios dice qué campos, no sus valores: son datos personales.
-- ---------------------------------------------------------------------------

-- Corrige la ficha. Al cambiar el correo, el acceso pasa a la cuenta que lo tenga verificado: quien
-- entraba con el anterior deja de ver estos datos.
create function public.update_player(
  p_player_id uuid,
  p_first_name text,
  p_last_name text,
  p_display_name text,
  p_email text,
  p_phone text,
  p_birth_date date
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.player_private;
  v_fields text[];
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- El mismo bloqueo que usa cada inscripción, y en el mismo orden: primero el correo.
  perform pg_advisory_xact_lock(hashtextextended(p_email, 0));
  select * into v_old from public.player_private where player_id = p_player_id for update;
  if not found then
    raise exception 'player_not_found' using errcode = 'P0001';
  end if;

  v_fields := array_remove(array[
    case when v_old.first_name <> p_first_name then 'first_name' end,
    case when v_old.last_name <> p_last_name then 'last_name' end,
    case when v_old.email <> p_email then 'email' end,
    case when v_old.phone <> p_phone then 'phone' end,
    case when v_old.birth_date <> p_birth_date then 'birth_date' end], null);

  if v_fields <> '{}' then
    update public.player_private
       set first_name = p_first_name, last_name = p_last_name, email = p_email,
           phone = p_phone, birth_date = p_birth_date,
           user_id = case when v_old.email = p_email then user_id else (
             select u.id from auth.users u
              where lower(u.email) = p_email and u.email_confirmed_at is not null
                and not exists (select 1 from public.player_private o
                                 where o.user_id = u.id and o.player_id <> p_player_id)
              limit 1) end
     where player_id = p_player_id;
    if v_fields && array['first_name', 'last_name'] then
      update public.players set display_name = p_display_name where id = p_player_id;
    end if;
    insert into public.audit_log (actor_id, action, entity, entity_id, changes)
    values (auth.uid(), 'update', 'players', p_player_id::text, jsonb_build_object('fields', v_fields));
  end if;

  -- Lo que se envió en una inscripción y ahora coincide con la ficha ya no hay que revisarlo.
  update public.registration_submissions s set needs_review = false
    from public.registration_players rp
   where rp.registration_id = s.registration_id and rp.slot = s.slot and rp.replaced_at is null
     and rp.player_id = p_player_id and s.needs_review
     and private.comparable_name((s.submitted ->> 'first_name') || ' ' || (s.submitted ->> 'last_name'))
           = private.comparable_name(p_first_name || ' ' || p_last_name)
     and s.submitted ->> 'phone' = p_phone
     and (s.submitted ->> 'birth_date')::date = p_birth_date;
end $$;

-- Da por revisados los datos de una inscripción que no coinciden con la ficha, sin cambiarla.
create function public.resolve_player_review(p_registration_id uuid, p_slot smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  update public.registration_submissions set needs_review = false
   where registration_id = p_registration_id and slot = p_slot and needs_review;
  if found then
    insert into public.audit_log (actor_id, action, entity, entity_id, changes)
    values (auth.uid(), 'data_reviewed', 'registrations', p_registration_id::text,
      jsonb_build_object('slot', p_slot));
  end if;
end $$;

revoke all on function
  public.duplicate_tournament(uuid, text, text, date, date, timestamptz, timestamptz),
  public.update_player(uuid, text, text, text, text, text, date),
  public.resolve_player_review(uuid, smallint) from public, anon;
grant execute on function
  public.duplicate_tournament(uuid, text, text, date, date, timestamptz, timestamptz),
  public.update_player(uuid, text, text, text, text, text, date),
  public.resolve_player_review(uuid, smallint) to authenticated;
