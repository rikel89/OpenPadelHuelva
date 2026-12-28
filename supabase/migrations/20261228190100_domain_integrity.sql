-- Invariantes del dominio que la base de datos garantiza aunque falle la aplicación.

-- Una reserva caducada deja de ocupar plaza sin esperar a ninguna tarea programada.
create function private.occupies_place(
  p_status public.registration_status, p_hold_expires_at timestamptz
) returns boolean
language sql stable set search_path = '' as $$
  select p_status = 'confirmed'
      or (p_status = 'pending_payment' and p_hold_expires_at > now())
$$;

-- Aforo: serializa por categoría para que dos altas simultáneas no compartan la última plaza.
create function private.enforce_capacity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_capacity integer;
  v_taken integer;
begin
  if not private.occupies_place(new.status, new.hold_expires_at) then
    return new;
  end if;
  -- Confirmar una reserva vigente no consume otra plaza.
  if tg_op = 'UPDATE'
     and new.tournament_category_id = old.tournament_category_id
     and private.occupies_place(old.status, old.hold_expires_at) then
    return new;
  end if;

  select capacity into v_capacity
    from public.tournament_categories
   where id = new.tournament_category_id
     for update;

  select count(*) into v_taken
    from public.registrations r
   where r.tournament_category_id = new.tournament_category_id
     and r.id <> new.id
     and private.occupies_place(r.status, r.hold_expires_at);

  if v_taken >= v_capacity then
    raise exception 'category_full' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger enforce_capacity
  before insert or update of status, hold_expires_at, tournament_category_id
  on public.registrations
  for each row execute function private.enforce_capacity();

create function private.sync_live_players() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.registration_players
     set is_live = new.status in ('pending_payment', 'confirmed')
   where registration_id = new.id;
  return null;
end $$;

create trigger sync_live_players
  after update of status on public.registrations
  for each row when (old.status is distinct from new.status)
  execute function private.sync_live_players();

create function private.set_live_on_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select r.status in ('pending_payment', 'confirmed') into new.is_live
    from public.registrations r where r.id = new.registration_id;
  return new;
end $$;

create trigger set_live_on_insert
  before insert on public.registration_players
  for each row execute function private.set_live_on_insert();

-- Una pareja tiene exactamente dos integrantes. Se comprueba al cerrar la transacción.
create function private.enforce_two_players() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_registration_id uuid;
  v_count integer;
begin
  if tg_table_name = 'registrations' then
    v_registration_id := new.id;
  elsif tg_op = 'DELETE' then
    v_registration_id := old.registration_id;
  else
    v_registration_id := new.registration_id;
  end if;

  if not exists (select 1 from public.registrations where id = v_registration_id) then
    return null;
  end if;

  select count(*) into v_count
    from public.registration_players
   where registration_id = v_registration_id and replaced_at is null;

  if v_count <> 2 then
    raise exception 'pair_requires_two_players' using errcode = 'P0001';
  end if;
  return null;
end $$;

create constraint trigger enforce_two_players
  after insert on public.registrations
  deferrable initially deferred
  for each row execute function private.enforce_two_players();
create constraint trigger enforce_two_players
  after insert or update or delete on public.registration_players
  deferrable initially deferred
  for each row execute function private.enforce_two_players();

-- Solo las parejas confirmadas de esa misma categoría entran en un sorteo.
create function private.enforce_confirmed_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1
      from public.registrations r
      join public.draws d on d.tournament_category_id = r.tournament_category_id
     where r.id = new.registration_id and d.id = new.draw_id and r.status = 'confirmed'
  ) then
    raise exception 'entry_not_confirmed' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger enforce_confirmed_entry
  before insert or update on public.draw_entries
  for each row execute function private.enforce_confirmed_entry();

-- ---------------------------------------------------------------------------
-- Vinculación de la cuenta con el jugador, solo con el correo ya verificado
-- ---------------------------------------------------------------------------
create function private.link_player_to_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    update public.player_private
       set user_id = new.id
     where email = lower(new.email) and user_id is null
       and not exists (select 1 from public.player_private p where p.user_id = new.id);
  end if;
  return null;
end $$;

create trigger link_player_to_user
  after insert or update of email_confirmed_at, email on auth.users
  for each row execute function private.link_player_to_user();

create function private.link_user_to_player() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    select u.id into new.user_id
      from auth.users u
     where lower(u.email) = new.email and u.email_confirmed_at is not null
       and not exists (select 1 from public.player_private p where p.user_id = u.id)
     limit 1;
  end if;
  return new;
end $$;

create trigger link_user_to_player
  before insert on public.player_private
  for each row execute function private.link_user_to_player();
