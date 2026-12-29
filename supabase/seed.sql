-- Datos de demostración para desarrollo local. TODAS las personas son ficticias.
-- No ejecutar en producción.

-- Cuentas de prueba, con la contraseña `padel-local-2026`. Solo existen en la base local.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
       extensions.crypt('padel-local-2026', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from (values
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@openpadel.test'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'jugador@openpadel.test')
  ) as u (id, email);

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now()
  from auth.users where email like '%@openpadel.test';

insert into public.staff_members (user_id) values ('a0000000-0000-4000-8000-000000000001');

insert into public.categories (slug, name, short_name, gender, sort_order) values
  ('segunda-masculina', 'Segunda masculina', '2ª Masculina', 'male', 10),
  ('tercera-masculina', 'Tercera masculina', '3ª Masculina', 'male', 20),
  ('cuarta-masculina', 'Cuarta masculina', '4ª Masculina', 'male', 30),
  ('quinta-masculina', 'Quinta masculina', '5ª Masculina', 'male', 40),
  ('segunda-tercera-femenina', 'Segunda y tercera femenina', '2ª / 3ª Femenina', 'female', 50),
  ('cuarta-quinta-femenina', 'Cuarta y quinta femenina', '4ª / 5ª Femenina', 'female', 60);

insert into public.clubs (id, name, address, city) values
  ('c0000000-0000-4000-8000-000000000001', 'Club Demo Pádel', 'Dirección de ejemplo, 1', 'Huelva');
insert into public.courts (club_id, name, sort_order)
select 'c0000000-0000-4000-8000-000000000001', 'Pista ' || n, n from generate_series(1, 4) n;

insert into public.sponsors (id, name) values
  ('50000000-0000-4000-8000-000000000001', 'Patrocinador de ejemplo');

insert into public.tournaments (
  id, slug, name, description, status, club_id, starts_on, ends_on,
  registration_opens_at, registration_closes_at, pairs_public, draws_public
) values
  ('70000000-0000-4000-8000-000000000001', 'torneo-de-enero', 'Torneo de Enero',
   'Dos días de competición por parejas en Huelva, con seis categorías.',
   'published', 'c0000000-0000-4000-8000-000000000001', '2027-01-23', '2027-01-24',
   '2026-12-20 10:00 Europe/Madrid', '2027-01-20 22:00 Europe/Madrid', true, true),
  ('70000000-0000-4000-8000-000000000002', 'torneo-de-primavera', 'Torneo de Primavera',
   'Segunda cita del circuito.',
   'published', 'c0000000-0000-4000-8000-000000000001', '2027-04-10', '2027-04-11',
   '2027-03-01 10:00 Europe/Madrid', '2027-04-07 22:00 Europe/Madrid', true, true),
  ('70000000-0000-4000-8000-000000000003', 'torneo-de-verano', 'Torneo de Verano', null,
   'draft', null, '2027-07-03', '2027-07-04', null, null, true, true);

update public.tournaments
   set regulations = 'Texto de ejemplo. La normativa real la redactará la organización.'
 where id = '70000000-0000-4000-8000-000000000001';

insert into public.tournament_categories (tournament_id, category_id, capacity, price_cents)
select t.id, c.id, 8, 4000 from public.tournaments t cross join public.categories c;

-- 4ª masculina tiene 12 parejas: su sorteo necesita pases sin rival.
update public.tournament_categories tc set capacity = 16
  from public.categories c
 where c.id = tc.category_id and c.slug = 'cuarta-masculina'
   and tc.tournament_id = '70000000-0000-4000-8000-000000000001';

insert into public.tournament_prizes (tournament_id, bracket, title, sort_order) values
  ('70000000-0000-4000-8000-000000000001', 'main', 'Trofeo para la pareja campeona', 1),
  ('70000000-0000-4000-8000-000000000001', 'main', 'Trofeo para la pareja finalista', 2),
  ('70000000-0000-4000-8000-000000000001', 'consolation', 'Trofeo para la pareja campeona', 3);
insert into public.tournament_sponsors (tournament_id, sponsor_id) values
  ('70000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001');

-- Parejas del Torneo de Enero: 5ª completa y el resto a distinto ritmo.
do $$
declare
  v_male text[] := array['Jesús','David','Raúl','Javier','Pablo','Fernando','Carlos','Daniel',
    'Álvaro','Mario','Sergio','Iván','Hugo','Adrián','Rubén','Óscar'];
  v_female text[] := array['Lucía','Marta','Elena','Sara','Paula','Nuria','Irene','Carmen',
    'Alba','Rocío','Laura','Clara','Inés','Julia','Silvia','Eva'];
  v_last text[] := array['Romero','Molina','León','Torres','Ortega','Sánchez','Navarro','Ramírez',
    'Villegas','Prieto','Gómez','Ruiz','Castro','Delgado','Vega','Campos','Iglesias','Serrano','Reyes'];
  v_n integer := 0;
  v_tc record;
  v_pair integer;
  v_slot integer;
  v_registration uuid;
  v_player uuid;
  v_first text;
  v_surname text;
  v_confirmed integer;
begin
  for v_tc in
    select tc.id, c.slug, c.gender, tc.price_cents
      from public.tournament_categories tc join public.categories c on c.id = tc.category_id
     where tc.tournament_id = '70000000-0000-4000-8000-000000000001'
     order by c.sort_order desc
  loop
    v_confirmed := case v_tc.slug
      when 'quinta-masculina' then 8 when 'cuarta-masculina' then 12
      when 'tercera-masculina' then 5 when 'segunda-masculina' then 3
      when 'cuarta-quinta-femenina' then 7 else 4 end;
    for v_pair in 1 .. v_confirmed loop
      v_registration := gen_random_uuid();
      insert into public.registrations (id, tournament_category_id, status, price_cents, confirmed_at)
      values (v_registration, v_tc.id, 'confirmed', v_tc.price_cents, now());
      -- Se cobra el día del torneo: solo algunas parejas han pagado ya.
      if v_pair <= 2 then
        insert into public.payments (registration_id, method, status, amount_cents, paid_at)
        values (v_registration, 'manual', 'succeeded', v_tc.price_cents, now());
      end if;
      for v_slot in 1 .. 2 loop
        v_first := case when v_tc.gender = 'male'
          then v_male[v_n % 16 + 1] else v_female[v_n % 16 + 1] end;
        v_surname := v_last[(v_n * 7) % 19 + 1];
        insert into public.players (display_name)
        values (v_first || ' ' || v_surname) returning id into v_player;
        insert into public.player_private
          (player_id, first_name, last_name, email, phone, birth_date)
        values (v_player, v_first, v_surname,
          case when v_tc.slug = 'quinta-masculina' and v_pair = 1 and v_slot = 1
            then 'jugador@openpadel.test' else 'jugador' || v_n || '@example.com' end,
          '+3460000' || lpad(v_n::text, 4, '0'), date '1985-01-15' + v_n * 97);
        insert into public.registration_players
          (registration_id, tournament_category_id, player_id, slot)
        values (v_registration, v_tc.id, v_player, v_slot);
        v_n := v_n + 1;
      end loop;
    end loop;
  end loop;
end $$;

-- Cuadro de 5ª publicado, con los cruces y horarios del modelo de la empresa.
do $$
declare
  v_tc uuid;
  v_draw uuid;
  v_final uuid := gen_random_uuid();
  v_semis uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  v_consolation_final uuid := gen_random_uuid();
  v_consolation_semis uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  v_entries uuid[];
  i integer;
begin
  select tc.id into v_tc
    from public.tournament_categories tc join public.categories c on c.id = tc.category_id
   where tc.tournament_id = '70000000-0000-4000-8000-000000000001' and c.slug = 'quinta-masculina';
  update public.tournament_categories set is_open = false where id = v_tc;

  insert into public.draws (tournament_category_id, status, random_seed, rules_snapshot, published_at)
  values (v_tc, 'published', 'demo', '{"consolationEnabled": true}', now()) returning id into v_draw;

  insert into public.draw_entries (draw_id, registration_id, position)
  select v_draw, r.id, row_number() over (order by min(pp.phone))
    from public.registrations r
    join public.registration_players rp on rp.registration_id = r.id
    join public.player_private pp on pp.player_id = rp.player_id
   where r.tournament_category_id = v_tc
   group by r.id;
  select array_agg(registration_id order by position) into v_entries
    from public.draw_entries where draw_id = v_draw;

  insert into public.matches
    (id, draw_id, bracket, round, position, status, scheduled_at, winner_to_match_id, winner_to_slot)
  values
    (v_final, v_draw, 'main', 3, 1, 'scheduled', '2027-01-23 18:00 Europe/Madrid', null, null),
    (v_semis[1], v_draw, 'main', 2, 1, 'scheduled', '2027-01-23 15:00 Europe/Madrid', v_final, 1),
    (v_semis[2], v_draw, 'main', 2, 2, 'scheduled', '2027-01-23 16:00 Europe/Madrid', v_final, 2),
    (v_consolation_final, v_draw, 'consolation', 2, 1, 'scheduled', '2027-01-23 17:00 Europe/Madrid', null, null),
    (v_consolation_semis[1], v_draw, 'consolation', 1, 1, 'scheduled', '2027-01-23 14:00 Europe/Madrid', v_consolation_final, 1),
    (v_consolation_semis[2], v_draw, 'consolation', 1, 2, 'scheduled', '2027-01-23 15:00 Europe/Madrid', v_consolation_final, 2);
  for i in 1 .. 4 loop
    insert into public.matches (draw_id, bracket, round, position, registration_a_id, registration_b_id,
      status, scheduled_at, court_id, winner_to_match_id, winner_to_slot, loser_to_match_id, loser_to_slot)
    values (v_draw, 'main', 1, i, v_entries[2 * i - 1], v_entries[2 * i], 'scheduled',
      '2027-01-23 12:00 Europe/Madrid',
      (select id from public.courts where name = 'Pista ' || i),
      v_semis[(i + 1) / 2], case when i % 2 = 1 then 1 else 2 end,
      v_consolation_semis[(i + 1) / 2], case when i % 2 = 1 then 1 else 2 end);
  end loop;
end $$;

-- Los datos de demostración no son avisos: que no llegue un correo por cada pareja ficticia.
set constraints all immediate;
delete from public.email_messages;
