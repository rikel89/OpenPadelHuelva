-- Open Pádel Tour: esquema base.
-- Convenciones: código en inglés, textos en español. Importes en céntimos. Fechas en timestamptz.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('admin');
create type public.category_gender as enum ('male', 'female', 'mixed');
create type public.tournament_status as enum
  ('draft', 'published', 'in_progress', 'finished', 'archived', 'cancelled');
create type public.registration_status as enum
  ('pending_payment', 'confirmed', 'cancelled', 'refunded');
create type public.registration_source as enum ('online', 'manual');
create type public.consent_kind as enum ('regulations', 'privacy');
create type public.payment_method as enum ('stripe', 'manual');
create type public.payment_status as enum
  ('pending', 'succeeded', 'failed', 'expired', 'partially_refunded', 'refunded');
create type public.bracket_kind as enum ('main', 'consolation');
create type public.draw_status as enum ('draft', 'published', 'superseded');
create type public.match_status as enum
  ('pending', 'scheduled', 'in_progress', 'finished', 'postponed', 'cancelled');
create type public.match_outcome as enum ('played', 'retirement', 'walkover', 'bye');

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Personas
-- ---------------------------------------------------------------------------
create table public.staff_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.staff_role not null default 'admin',
  created_at timestamptz not null default now()
);

-- Identidad deportiva permanente. No contiene datos personales de contacto.
create table public.players (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Datos personales. El correo identifica a la persona y evita perfiles duplicados.
create table public.player_private (
  player_id uuid primary key references public.players (id) on delete restrict,
  user_id uuid unique references auth.users (id) on delete set null,
  first_name text not null check (length(btrim(first_name)) between 1 and 80),
  last_name text not null check (length(btrim(last_name)) between 1 and 120),
  email text not null unique check (email = lower(btrim(email)) and position('@' in email) > 1),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  birth_date date not null check (birth_date > date '1900-01-01'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  short_name text not null,
  gender public.category_gender not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  city text not null,
  created_at timestamptz not null default now()
);

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  unique (club_id, name)
);

create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_path text,
  website_url text check (website_url is null or website_url ~ '^https://'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Torneos
-- ---------------------------------------------------------------------------
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  description text,
  status public.tournament_status not null default 'draft',
  club_id uuid references public.clubs (id) on delete restrict,
  starts_on date not null,
  ends_on date not null,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  poster_path text,
  regulations text,
  -- Duración de la reserva de plaza mientras se paga. Stripe Checkout exige al menos 30 minutos.
  hold_minutes integer not null default 35 check (hold_minutes between 30 and 1440),
  -- Reglas deportivas. Las claves ausentes están SIN DECIDIR (ver PENDING_DECISIONS.md).
  rules jsonb not null default '{}' check (jsonb_typeof(rules) = 'object'),
  -- NULL = visibilidad sin decidir; se trata como privada.
  pairs_public boolean,
  draws_public boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (registration_closes_at is null or registration_opens_at is null
         or registration_closes_at > registration_opens_at)
);
create index tournaments_status_starts_on_idx on public.tournaments (status, starts_on);
create index tournaments_club_id_idx on public.tournaments (club_id);

create table public.tournament_categories (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  capacity integer not null check (capacity between 2 and 256),
  price_cents integer not null check (price_cents >= 0),
  is_open boolean not null default true,
  -- Sustituyen, clave a clave, a las reglas del torneo.
  rules jsonb not null default '{}' check (jsonb_typeof(rules) = 'object'),
  created_at timestamptz not null default now(),
  unique (tournament_id, category_id),
  unique (id, tournament_id)
);
create index tournament_categories_category_id_idx on public.tournament_categories (category_id);

create table public.tournament_prizes (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  tournament_category_id uuid,
  bracket public.bracket_kind,
  title text not null,
  description text,
  sort_order integer not null default 0,
  foreign key (tournament_category_id, tournament_id)
    references public.tournament_categories (id, tournament_id) on delete cascade
);
create index tournament_prizes_tournament_id_idx on public.tournament_prizes (tournament_id);

create table public.tournament_sponsors (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  sponsor_id uuid not null references public.sponsors (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (tournament_id, sponsor_id)
);
create index tournament_sponsors_sponsor_id_idx on public.tournament_sponsors (sponsor_id);

-- ---------------------------------------------------------------------------
-- Inscripciones
-- ---------------------------------------------------------------------------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default
    ('OPT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  tournament_category_id uuid not null
    references public.tournament_categories (id) on delete restrict,
  status public.registration_status not null default 'pending_payment',
  source public.registration_source not null default 'online',
  price_cents integer not null check (price_cents >= 0),
  hold_expires_at timestamptz,
  -- La envía el formulario: repetir la misma petición no crea otra inscripción.
  idempotency_key uuid not null unique default gen_random_uuid(),
  notes text check (length(notes) <= 1000),
  confirmed_at timestamptz,
  closed_at timestamptz,
  close_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tournament_category_id),
  check (status <> 'pending_payment' or hold_expires_at is not null),
  check (status <> 'confirmed' or confirmed_at is not null)
);
create index registrations_category_status_idx
  on public.registrations (tournament_category_id, status);

-- Integrantes de la pareja. Una sustitución cierra la fila anterior y crea otra.
create table public.registration_players (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null,
  tournament_category_id uuid not null,
  player_id uuid not null references public.players (id) on delete restrict,
  slot smallint not null check (slot in (1, 2)),
  replaced_at timestamptz,
  -- Lo mantiene un trigger: verdadero mientras la inscripción siga viva.
  is_live boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (registration_id, tournament_category_id)
    references public.registrations (id, tournament_category_id)
    on update cascade on delete restrict
);
create unique index registration_players_slot_key
  on public.registration_players (registration_id, slot) where replaced_at is null;
create unique index registration_players_member_key
  on public.registration_players (registration_id, player_id) where replaced_at is null;
-- Un jugador, una sola pareja viva por torneo y categoría.
create unique index registration_players_one_pair_key
  on public.registration_players (tournament_category_id, player_id)
  where replaced_at is null and is_live;
create index registration_players_player_id_idx on public.registration_players (player_id);

-- Datos tal como se escribieron en el formulario. Si no coinciden con un perfil existente
-- no se sobrescribe nada ni se avisa a quien inscribe: lo revisa la organización.
create table public.registration_submissions (
  registration_id uuid not null references public.registrations (id) on delete restrict,
  slot smallint not null check (slot in (1, 2)),
  submitted jsonb not null check (jsonb_typeof(submitted) = 'object'),
  needs_review boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (registration_id, slot)
);

create table public.registration_consents (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete restrict,
  player_id uuid not null references public.players (id) on delete restrict,
  kind public.consent_kind not null,
  document_version text not null,
  accepted_at timestamptz not null default now(),
  -- Falso si la aceptación la marcó el compañero que hizo la inscripción.
  accepted_in_person boolean not null,
  unique (registration_id, player_id, kind, document_version)
);
create index registration_consents_player_id_idx on public.registration_consents (player_id);

-- ---------------------------------------------------------------------------
-- Pagos
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete restrict,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount_cents integer not null check (amount_cents >= 0),
  refunded_cents integer not null default 0,
  currency text not null default 'eur' check (currency = 'eur'),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  recorded_by uuid references auth.users (id) on delete set null,
  notes text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (refunded_cents between 0 and amount_cents),
  check (method = 'stripe' or stripe_checkout_session_id is null)
);
create index payments_registration_id_idx on public.payments (registration_id);
create index payments_recorded_by_idx on public.payments (recorded_by);

-- Idempotencia del webhook: el id del evento de Stripe es la clave primaria.
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text
);

-- ---------------------------------------------------------------------------
-- Competición (el motor que las rellena llega en la fase 3)
-- ---------------------------------------------------------------------------
create table public.draws (
  id uuid primary key default gen_random_uuid(),
  tournament_category_id uuid not null
    references public.tournament_categories (id) on delete restrict,
  status public.draw_status not null default 'draft',
  -- Semilla del sorteo: permite reproducirlo y auditarlo.
  random_seed text not null,
  -- Reglas vigentes al sortear. Cambiar el torneo después no altera el cuadro.
  rules_snapshot jsonb not null check (jsonb_typeof(rules_snapshot) = 'object'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);
create unique index draws_one_published_key
  on public.draws (tournament_category_id) where status = 'published';
create index draws_tournament_category_id_idx on public.draws (tournament_category_id);

create table public.draw_entries (
  draw_id uuid not null references public.draws (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete restrict,
  position integer not null check (position > 0),
  seed_number integer check (seed_number > 0),
  primary key (draw_id, registration_id),
  unique (draw_id, position),
  unique (draw_id, seed_number)
);
create index draw_entries_registration_id_idx on public.draw_entries (registration_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws (id) on delete cascade,
  bracket public.bracket_kind not null,
  round integer not null check (round > 0),
  position integer not null check (position > 0),
  registration_a_id uuid,
  registration_b_id uuid,
  winner_id uuid,
  status public.match_status not null default 'pending',
  outcome public.match_outcome,
  court_id uuid references public.courts (id) on delete restrict,
  scheduled_at timestamptz,
  -- El avance es un dato del cuadro, no una regla escrita en el código.
  winner_to_match_id uuid,
  winner_to_slot smallint check (winner_to_slot in (1, 2)),
  loser_to_match_id uuid,
  loser_to_slot smallint check (loser_to_slot in (1, 2)),
  -- Control de concurrencia al corregir resultados.
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  unique (id, draw_id),
  unique (draw_id, bracket, round, position),
  foreign key (draw_id, registration_a_id) references public.draw_entries (draw_id, registration_id),
  foreign key (draw_id, registration_b_id) references public.draw_entries (draw_id, registration_id),
  foreign key (winner_to_match_id, draw_id) references public.matches (id, draw_id)
    deferrable initially deferred,
  foreign key (loser_to_match_id, draw_id) references public.matches (id, draw_id)
    deferrable initially deferred,
  check (registration_a_id <> registration_b_id),
  check (winner_id is null
         or winner_id is not distinct from registration_a_id
         or winner_id is not distinct from registration_b_id),
  check ((winner_to_match_id is null) = (winner_to_slot is null)),
  check ((loser_to_match_id is null) = (loser_to_slot is null)),
  check (status <> 'finished' or (winner_id is not null and outcome is not null)),
  check (status <> 'scheduled' or scheduled_at is not null)
);
create index matches_scheduled_at_idx on public.matches (scheduled_at);
create index matches_court_id_idx on public.matches (court_id, scheduled_at);

create table public.match_sets (
  match_id uuid not null references public.matches (id) on delete cascade,
  set_number smallint not null check (set_number > 0),
  games_a smallint not null check (games_a >= 0),
  games_b smallint not null check (games_b >= 0),
  tiebreak_a smallint check (tiebreak_a >= 0),
  tiebreak_b smallint check (tiebreak_b >= 0),
  primary key (match_id, set_number)
);

-- ---------------------------------------------------------------------------
-- Registro de cambios. `changes` no debe incluir datos personales.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text not null,
  changes jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id, created_at desc);
create index audit_log_actor_id_idx on public.audit_log (actor_id);

create trigger set_updated_at before update on public.players
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.player_private
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.tournaments
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.registrations
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.payments
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.matches
  for each row execute function private.set_updated_at();
