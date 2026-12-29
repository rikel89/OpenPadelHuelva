-- Quien inscribe da los datos de su pareja y acepta por ella. El correo de confirmación le dice quién ha
-- sido: es la primera comunicación que recibe y el RGPD obliga a informarla entonces (artículo 14).
create or replace function private.email_registration_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.email_kind;
begin
  if new.status = 'confirmed' then
    v_kind := 'registration_confirmed';
  elsif tg_op = 'UPDATE' and old.status = 'confirmed' then
    v_kind := 'registration_cancelled';
  else
    return null;
  end if;
  insert into public.email_messages (kind, tournament_id, registration_id, player_id, payload, expires_at)
  select v_kind, tc.tournament_id, new.id, rp.player_id,
         private.email_registration(new.id, rp.slot) || jsonb_build_object(
           'registered_by', case when exists (
             select 1 from public.registration_consents c
              where c.registration_id = new.id and c.player_id = rp.player_id and not c.accepted_in_person
           ) then private.shown_name(new.id, (3 - rp.slot)::smallint) end),
         now() + interval '3 days'
    from public.registration_players rp
    join public.tournament_categories tc on tc.id = rp.tournament_category_id
   where rp.registration_id = new.id and rp.replaced_at is null
     and private.is_running_tournament(tc.tournament_id)
   order by rp.slot;
  return null;
end $$;
