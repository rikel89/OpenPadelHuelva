-- Gestión de torneos desde el panel: reglas que protegen inscripciones ya hechas y registro de cambios.

-- Reducir las plazas nunca deja fuera a una pareja que ya ocupa la suya.
create function private.enforce_capacity_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_taken integer;
begin
  -- La fila ya está bloqueada por este UPDATE, igual que hace enforce_capacity al inscribir.
  select count(*) into v_taken
    from public.registrations r
   where r.tournament_category_id = new.id
     and private.occupies_place(r.status, r.hold_expires_at);
  if new.capacity < v_taken then
    raise exception 'capacity_below_taken' using errcode = 'P0001', detail = new.category_id::text;
  end if;
  return new;
end $$;

create trigger enforce_capacity_change
  before update of capacity on public.tournament_categories
  for each row when (new.capacity < old.capacity)
  execute function private.enforce_capacity_change();

-- Un borrador no es visible: ocultar un torneo con inscripciones se lo quitaría a sus jugadores.
create function private.enforce_draft_without_registrations() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1
      from public.registrations r
      join public.tournament_categories tc on tc.id = r.tournament_category_id
     where tc.tournament_id = new.id
  ) then
    raise exception 'tournament_has_registrations' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger enforce_draft_without_registrations
  before update of status on public.tournaments
  for each row when (new.status = 'draft' and old.status <> 'draft')
  execute function private.enforce_draft_without_registrations();

-- ---------------------------------------------------------------------------
-- Registro de cambios de torneos y categorías: quién, cuándo y qué campos
-- ---------------------------------------------------------------------------
create function private.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end;
  v_changes jsonb;
begin
  select coalesce(jsonb_object_agg(k.key, jsonb_build_object('old', v_old -> k.key, 'new', v_new -> k.key)), '{}')
    into v_changes
    from jsonb_object_keys(v_old || v_new) as k (key)
   where k.key not in ('id', 'created_at', 'updated_at')
     and v_old -> k.key is distinct from v_new -> k.key;

  if tg_op <> 'UPDATE' or v_changes <> '{}' then
    insert into public.audit_log (actor_id, action, entity, entity_id, changes)
    values (auth.uid(), lower(tg_op), tg_table_name, coalesce(v_new ->> 'id', v_old ->> 'id'), v_changes);
  end if;
  return null;
end $$;

create trigger audit_change after insert or update or delete on public.tournaments
  for each row execute function private.audit_change();
create trigger audit_change after insert or update or delete on public.tournament_categories
  for each row execute function private.audit_change();
create trigger audit_change after insert or update or delete on public.categories
  for each row execute function private.audit_change();

revoke all on function private.enforce_capacity_change(),
  private.enforce_draft_without_registrations(), private.audit_change() from public;

-- ---------------------------------------------------------------------------
-- Operaciones del panel que deben completarse enteras o no hacerse.
-- Se ejecutan con los permisos de quien llama, así que RLS sigue aplicándose.
-- ---------------------------------------------------------------------------

-- p_categories: [{category_id, included, capacity, price_cents, is_open}].
-- Las categorías que no vienen en la lista no se tocan.
create function public.save_tournament_categories(p_tournament_id uuid, p_categories jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_row record;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  for v_row in
    select * from jsonb_to_recordset(p_categories) as x (
      category_id uuid, included boolean, capacity integer, price_cents integer, is_open boolean
    ) order by x.category_id
  loop
    if v_row.included then
      insert into public.tournament_categories as tc
        (tournament_id, category_id, capacity, price_cents, is_open)
      values (p_tournament_id, v_row.category_id, v_row.capacity, v_row.price_cents, v_row.is_open)
      on conflict (tournament_id, category_id) do update
        set capacity = excluded.capacity, price_cents = excluded.price_cents, is_open = excluded.is_open;
    else
      begin
        delete from public.tournament_categories
         where tournament_id = p_tournament_id and category_id = v_row.category_id;
      exception when foreign_key_violation then
        raise exception 'category_has_registrations'
          using errcode = 'P0001', detail = v_row.category_id::text;
      end;
    end if;
  end loop;
end $$;

create function public.delete_draft_tournament(p_tournament_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  perform 1 from public.tournaments where id = p_tournament_id and status = 'draft' for update;
  if not found then
    raise exception 'not_a_draft' using errcode = 'P0001';
  end if;
  delete from public.tournament_categories where tournament_id = p_tournament_id;
  delete from public.tournaments where id = p_tournament_id;
end $$;

revoke all on function public.save_tournament_categories(uuid, jsonb),
  public.delete_draft_tournament(uuid) from public, anon;
grant execute on function public.save_tournament_categories(uuid, jsonb),
  public.delete_draft_tournament(uuid) to authenticated;
