-- Carteles de torneo y logotipos de patrocinadores. Se guardan en la base de datos, ya reducidos por el
-- servidor: funcionan igual aunque Supabase Storage no esté en marcha y entran en la copia de seguridad.

create table public.images (
  id uuid primary key default gen_random_uuid(),
  -- Siempre WebP, sin metadatos: lo convierte el servidor al subirla.
  content bytea not null check (octet_length(content) between 1 and 5242880),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_at timestamptz not null default now()
);

-- `unique`: cada imagen es de un solo sitio, así que al sustituirla se puede borrar.
alter table public.tournaments
  add column poster_id uuid unique references public.images (id) on delete set null,
  drop column poster_path; -- Preparada para Storage; nunca se llegó a usar.
alter table public.sponsors
  add column logo_id uuid unique references public.images (id) on delete set null,
  drop column logo_path,
  add constraint sponsors_name_check check (length(btrim(name)) between 1 and 80);

create function private.delete_replaced_image() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.images
   where id = case tg_table_name when 'tournaments' then to_jsonb(old) ->> 'poster_id'
                                 else to_jsonb(old) ->> 'logo_id' end::uuid;
  return null;
end $$;

create trigger delete_replaced_poster after update of poster_id on public.tournaments
  for each row when (old.poster_id is not null and old.poster_id is distinct from new.poster_id)
  execute function private.delete_replaced_image();
create trigger delete_poster after delete on public.tournaments
  for each row when (old.poster_id is not null) execute function private.delete_replaced_image();
create trigger delete_replaced_logo after update of logo_id on public.sponsors
  for each row when (old.logo_id is not null and old.logo_id is distinct from new.logo_id)
  execute function private.delete_replaced_image();
create trigger delete_logo after delete on public.sponsors
  for each row when (old.logo_id is not null) execute function private.delete_replaced_image();

create trigger audit_change after insert or update or delete on public.sponsors
  for each row execute function private.audit_change();

-- ---------------------------------------------------------------------------
-- Permisos. El contenido no se lee de la tabla, sino con read_image.
-- ---------------------------------------------------------------------------
alter table public.images enable row level security;
grant select (id, width, height), insert on public.images to authenticated;
grant select (id, width, height) on public.images to anon;
grant all on public.images to service_role;

-- Las subconsultas pasan por RLS: el cartel de un borrador no aparece.
create policy "lectura de imagenes en uso" on public.images for select using (
  exists (select 1 from public.tournaments t where t.poster_id = images.id)
  or exists (select 1 from public.sponsors s where s.logo_id = images.id)
  or (select private.is_admin())
);
create policy "alta admin" on public.images for insert to authenticated
  with check ((select private.is_admin()));

-- Contenido en base64. Basta con conocer el id, que no se puede adivinar: así la imagen se guarda en cachés.
create function public.read_image(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(content, 'base64') from public.images where id = p_id
$$;

-- ---------------------------------------------------------------------------
-- Operaciones del panel. p_image: {content (base64), width, height}.
-- ---------------------------------------------------------------------------
create function private.add_image(p_image jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
begin
  if p_image is null or jsonb_typeof(p_image) = 'null' then
    return null;
  end if;
  insert into public.images (id, content, width, height)
  values (v_id, decode(p_image ->> 'content', 'base64'),
          (p_image ->> 'width')::integer, (p_image ->> 'height')::integer);
  return v_id;
end $$;

-- Sin imagen, quita el cartel que hubiera.
create function public.set_tournament_poster(p_tournament_id uuid, p_image jsonb default null) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  update public.tournaments set poster_id = private.add_image(p_image) where id = p_tournament_id;
  if not found then
    raise exception 'tournament_not_found' using errcode = 'P0001';
  end if;
end $$;

-- Crea el patrocinador si p_id es null. Sin imagen conserva el logotipo, salvo que se pida quitarlo.
create function public.save_sponsor(
  p_name text, p_website_url text default null, p_id uuid default null,
  p_logo jsonb default null, p_remove_logo boolean default false
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_logo uuid;
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  v_logo := private.add_image(p_logo);
  if p_id is null then
    insert into public.sponsors (name, website_url, logo_id) values (p_name, p_website_url, v_logo);
    return;
  end if;
  update public.sponsors
     set name = p_name, website_url = p_website_url,
         logo_id = case when v_logo is not null then v_logo when p_remove_logo then null else logo_id end
   where id = p_id;
  if not found then
    raise exception 'sponsor_not_found' using errcode = 'P0001';
  end if;
end $$;

-- Patrocinadores de un torneo: se sustituyen todos a la vez, en el orden en que llegan.
create function public.save_tournament_sponsors(p_tournament_id uuid, p_sponsor_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  -- Dos guardados simultáneos no deben mezclar sus listas.
  perform 1 from public.tournaments where id = p_tournament_id for update;

  delete from public.tournament_sponsors where tournament_id = p_tournament_id;
  insert into public.tournament_sponsors (tournament_id, sponsor_id, sort_order)
  select p_tournament_id, sponsor_id, position
    from unnest(p_sponsor_ids) with ordinality as x (sponsor_id, position);
end $$;

revoke all on function private.delete_replaced_image(), private.add_image(jsonb) from public;
grant execute on function private.add_image(jsonb) to authenticated;
revoke all on function public.read_image(uuid), public.set_tournament_poster(uuid, jsonb),
  public.save_sponsor(text, text, uuid, jsonb, boolean),
  public.save_tournament_sponsors(uuid, uuid[]) from public, anon;
grant execute on function public.read_image(uuid) to anon, authenticated;
grant execute on function public.set_tournament_poster(uuid, jsonb),
  public.save_sponsor(text, text, uuid, jsonb, boolean),
  public.save_tournament_sponsors(uuid, uuid[]) to authenticated;
