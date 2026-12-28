-- Permisos: todo cerrado por defecto y cada acceso concedido de forma explícita.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Funciones de apoyo. Viven en `private`, que la API no expone.
-- ---------------------------------------------------------------------------
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_members
     where user_id = (select auth.uid()) and role = 'admin'
  )
$$;

create function private.current_player_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select player_id from public.player_private where user_id = (select auth.uid())
$$;

create function private.is_visible_tournament(p_tournament_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tournaments where id = p_tournament_id and status <> 'draft'
  )
$$;

create function private.is_member(p_registration_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registration_players rp
     where rp.registration_id = p_registration_id
       and rp.replaced_at is null
       and rp.player_id = private.current_player_id()
  )
$$;

create function private.is_participant(p_tournament_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.registration_players rp
      join public.registrations r on r.id = rp.registration_id
      join public.tournament_categories tc on tc.id = r.tournament_category_id
     where tc.tournament_id = p_tournament_id
       and r.status = 'confirmed'
       and rp.replaced_at is null
       and rp.player_id = private.current_player_id()
  )
$$;

create function private.can_view_draw(p_draw_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1
      from public.draws d
      join public.tournament_categories tc on tc.id = d.tournament_category_id
      join public.tournaments t on t.id = tc.tournament_id
     where d.id = p_draw_id
       and d.status = 'published'
       and t.status <> 'draft'
       and (t.draws_public is true or private.is_participant(t.id))
  )
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function
  private.is_admin(), private.current_player_id(), private.is_visible_tournament(uuid),
  private.is_member(uuid), private.is_participant(uuid), private.can_view_draw(uuid)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Catálogo y torneos: lectura pública sin borradores, escritura de administración
-- ---------------------------------------------------------------------------
grant select on public.categories, public.clubs, public.courts, public.sponsors,
  public.tournaments, public.tournament_categories, public.tournament_prizes,
  public.tournament_sponsors to anon, authenticated;
grant insert, update, delete on public.categories, public.clubs, public.courts, public.sponsors,
  public.tournaments, public.tournament_categories, public.tournament_prizes,
  public.tournament_sponsors to authenticated;

create policy "lectura publica" on public.categories for select using (true);
create policy "lectura publica" on public.clubs for select using (true);
create policy "lectura publica" on public.courts for select using (true);
create policy "lectura publica" on public.sponsors for select using (true);
create policy "lectura publica" on public.tournaments for select
  using (status <> 'draft' or (select private.is_admin()));
create policy "lectura publica" on public.tournament_categories for select
  using (private.is_visible_tournament(tournament_id) or (select private.is_admin()));
create policy "lectura publica" on public.tournament_prizes for select
  using (private.is_visible_tournament(tournament_id) or (select private.is_admin()));
create policy "lectura publica" on public.tournament_sponsors for select
  using (private.is_visible_tournament(tournament_id) or (select private.is_admin()));

do $$
declare t text;
begin
  foreach t in array array['categories', 'clubs', 'courts', 'sponsors', 'tournaments',
    'tournament_categories', 'tournament_prizes', 'tournament_sponsors'] loop
    execute format('create policy "alta admin" on public.%I for insert to authenticated
      with check ((select private.is_admin()))', t);
    execute format('create policy "edicion admin" on public.%I for update to authenticated
      using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy "borrado admin" on public.%I for delete to authenticated
      using ((select private.is_admin()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Personas, inscripciones y pagos: solo lectura desde la API.
-- Las escrituras pasan por el servidor, que valida, audita y usa transacciones.
-- ---------------------------------------------------------------------------
grant select on public.staff_members, public.players, public.player_private,
  public.registrations, public.registration_players, public.registration_submissions,
  public.registration_consents, public.payments, public.audit_log to authenticated;

create policy "propio rol" on public.staff_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "propio o admin" on public.players for select to authenticated
  using (id = (select private.current_player_id()) or (select private.is_admin()));
create policy "propio o admin" on public.player_private for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "miembro o admin" on public.registrations for select to authenticated
  using ((select private.is_admin()) or private.is_member(id));
create policy "miembro o admin" on public.registration_players for select to authenticated
  using ((select private.is_admin()) or private.is_member(registration_id));
create policy "solo admin" on public.registration_submissions for select to authenticated
  using ((select private.is_admin()));
create policy "propio o admin" on public.registration_consents for select to authenticated
  using ((select private.is_admin()) or player_id = (select private.current_player_id()));
create policy "solo admin" on public.payments for select to authenticated
  using ((select private.is_admin()));
create policy "solo admin" on public.audit_log for select to authenticated
  using ((select private.is_admin()));
-- stripe_events no tiene políticas: solo la usa el servidor.

-- ---------------------------------------------------------------------------
-- Cuadros y partidos
-- ---------------------------------------------------------------------------
grant select on public.draws, public.draw_entries, public.matches, public.match_sets
  to anon, authenticated;

create policy "cuadro visible" on public.draws for select using (private.can_view_draw(id));
create policy "cuadro visible" on public.draw_entries for select using (private.can_view_draw(draw_id));
create policy "cuadro visible" on public.matches for select using (private.can_view_draw(draw_id));
create policy "cuadro visible" on public.match_sets for select using (
  exists (select 1 from public.matches m where m.id = match_id)
);

-- ---------------------------------------------------------------------------
-- Lecturas públicas sin datos personales
-- ---------------------------------------------------------------------------
create function public.tournament_availability(p_tournament_id uuid)
returns table (
  tournament_category_id uuid, capacity integer, confirmed integer, held integer, available integer
)
language sql stable security definer set search_path = '' as $$
  select tc.id, tc.capacity, c.confirmed, c.held,
         greatest(tc.capacity - c.confirmed - c.held, 0)
    from public.tournament_categories tc
    cross join lateral (
      select count(*) filter (where r.status = 'confirmed')::integer as confirmed,
             count(*) filter (where r.status = 'pending_payment'
                                and r.hold_expires_at > now())::integer as held
        from public.registrations r
       where r.tournament_category_id = tc.id
    ) c
   where tc.tournament_id = p_tournament_id
     and (private.is_visible_tournament(p_tournament_id) or private.is_admin())
$$;

-- Nombres visibles de las parejas que quien consulta tiene derecho a ver.
create function public.visible_pairs(p_tournament_id uuid)
returns table (
  registration_id uuid, tournament_category_id uuid, player_one text, player_two text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.tournament_category_id, p1.display_name, p2.display_name
    from public.registrations r
    join public.tournament_categories tc on tc.id = r.tournament_category_id
    join public.tournaments t on t.id = tc.tournament_id
    join public.registration_players rp1
      on rp1.registration_id = r.id and rp1.slot = 1 and rp1.replaced_at is null
    join public.players p1 on p1.id = rp1.player_id
    join public.registration_players rp2
      on rp2.registration_id = r.id and rp2.slot = 2 and rp2.replaced_at is null
    join public.players p2 on p2.id = rp2.player_id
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

grant execute on function public.tournament_availability(uuid), public.visible_pairs(uuid)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Archivos públicos de torneo: carteles, normativa y logotipos
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tournament-assets', 'tournament-assets', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "assets lectura admin" on storage.objects for select to authenticated
  using (bucket_id = 'tournament-assets' and (select private.is_admin()));
create policy "assets alta admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'tournament-assets' and (select private.is_admin()));
create policy "assets edicion admin" on storage.objects for update to authenticated
  using (bucket_id = 'tournament-assets' and (select private.is_admin()))
  with check (bucket_id = 'tournament-assets' and (select private.is_admin()));
create policy "assets borrado admin" on storage.objects for delete to authenticated
  using (bucket_id = 'tournament-assets' and (select private.is_admin()));
