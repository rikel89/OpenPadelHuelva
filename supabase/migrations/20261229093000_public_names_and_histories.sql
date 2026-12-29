-- Decisiones de la empresa del 29/12/2026: los nombres se muestran con apellidos, los listados de
-- parejas son públicos y el historial de un jugador lo ve cualquiera que haya entrado con su cuenta.

-- Las referencias nuevas llevan las iniciales del nombre definitivo. Las ya enviadas no cambian.
alter table public.registrations alter column reference
  set default ('OPH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));

-- ---------------------------------------------------------------------------
-- Nombres con apellidos
-- ---------------------------------------------------------------------------
-- Caben los 80 caracteres del nombre, los 120 de los apellidos y el espacio.
alter table public.players drop constraint players_display_name_check;
alter table public.players add constraint players_display_name_check
  check (length(btrim(display_name)) between 1 and 201);

update public.players p
   set display_name = regexp_replace(btrim(pp.first_name) || ' ' || btrim(pp.last_name), '\s+', ' ', 'g')
  from public.player_private pp
 where pp.player_id = p.id;

update public.registration_submissions
   set submitted = jsonb_set(submitted, '{display_name}', to_jsonb(regexp_replace(
         btrim(submitted ->> 'first_name') || ' ' || btrim(submitted ->> 'last_name'), '\s+', ' ', 'g')))
 where submitted ? 'first_name' and submitted ? 'last_name';

-- ---------------------------------------------------------------------------
-- Listados de parejas públicos
-- ---------------------------------------------------------------------------
-- Un torneo todavía puede cerrarlos con `false`.
update public.tournaments set pairs_public = true where pairs_public is null;
alter table public.tournaments alter column pairs_public set default true;
alter table public.tournaments alter column pairs_public set not null;

-- ---------------------------------------------------------------------------
-- Historial de cada jugador, para quien haya entrado con su cuenta
-- ---------------------------------------------------------------------------

-- Si los datos enviados no coinciden con la ficha, enlazar la pareja con el jugador diría de quién es
-- el correo que se escribió. Esas inscripciones no se relacionan con nadie hasta revisarlas.
create function private.is_under_review(p_registration_id uuid, p_slot smallint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registration_submissions s
     where s.registration_id = p_registration_id and s.slot = p_slot and s.needs_review
  )
$$;
revoke all on function private.is_under_review(uuid, smallint) from public;

-- Quién es cada jugador de las parejas visibles, para enlazar su historial.
create function public.pair_players(p_tournament_id uuid)
returns table (registration_id uuid, slot smallint, player_id uuid)
language sql stable security definer set search_path = '' as $$
  select rp.registration_id, rp.slot, rp.player_id
    from public.visible_pairs(p_tournament_id) v
    join public.registration_players rp on rp.registration_id = v.registration_id and rp.replaced_at is null
   where (select private.is_admin()) or not private.is_under_review(rp.registration_id, rp.slot)
$$;

-- Inscripciones confirmadas de un jugador. Los resultados salen de los cuadros, con sus permisos.
create function public.player_entries(p_player_id uuid)
returns table (
  registration_id uuid, player_name text, partner_id uuid, partner_slot smallint,
  category_slug text, category_name text,
  tournament_id uuid, tournament_slug text, tournament_name text,
  tournament_status public.tournament_status, starts_on date, ends_on date
)
language sql stable security definer set search_path = '' as $$
  with viewer as (
    select private.is_admin() as is_admin,
           coalesce(p_player_id = private.current_player_id(), false) as is_self
  )
  select r.id, p.display_name,
         case when viewer.is_admin or not private.is_under_review(r.id, mate.slot) then mate.player_id end,
         mate.slot, c.slug, c.name, t.id, t.slug, t.name, t.status, t.starts_on, t.ends_on
    from viewer
    join public.players p on p.id = p_player_id
    join public.registration_players rp on rp.player_id = p.id and rp.replaced_at is null
    join public.registrations r on r.id = rp.registration_id and r.status = 'confirmed'
    join public.tournament_categories tc on tc.id = r.tournament_category_id
    join public.categories c on c.id = tc.category_id
    join public.tournaments t on t.id = tc.tournament_id
    left join public.registration_players mate
      on mate.registration_id = r.id and mate.slot <> rp.slot and mate.replaced_at is null
   where viewer.is_admin or viewer.is_self
      or (t.status <> 'draft' and t.pairs_public and not private.is_under_review(r.id, rp.slot))
$$;

revoke all on function public.pair_players(uuid), public.player_entries(uuid) from public, anon;
grant execute on function public.pair_players(uuid), public.player_entries(uuid) to authenticated, service_role;
