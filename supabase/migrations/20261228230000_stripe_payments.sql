-- Pago de la inscripción con Stripe Checkout. Solo confirma el aviso firmado de Stripe (webhook).

-- Hasta cuándo admite el pago la página de Stripe. La plaza se guarda siempre un poco más.
alter table public.payments add column expires_at timestamptz;

-- Una inscripción no puede tener dos páginas de pago abiertas a la vez.
create unique index payments_one_open_stripe_key
  on public.payments (registration_id) where method = 'stripe' and status = 'pending';

-- Prepara el pago de una reserva vigente, o devuelve el que ya estaba en marcha.
-- Stripe exige que su página dure al menos 30 minutos: si a la reserva le queda menos, se alarga.
-- Solo puede ocurrir una vez, porque el pago abierto se reutiliza y caduca antes que la reserva.
create function public.start_stripe_payment(p_token uuid)
returns table (payment_id uuid, amount_cents integer, session_id text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_registration public.registrations;
  v_payment public.payments;
begin
  select * into v_registration from public.registrations where access_token = p_token for update;
  if not found
     or v_registration.status <> 'pending_payment' or v_registration.hold_expires_at <= now()
     or not exists (
       select 1 from public.tournament_categories tc
         join public.tournaments t on t.id = tc.tournament_id
        where tc.id = v_registration.tournament_category_id and t.status = 'published'
     ) then
    raise exception 'payment_not_available' using errcode = 'P0001';
  end if;

  select * into v_payment from public.payments p
   where p.registration_id = v_registration.id and p.method = 'stripe' and p.status = 'pending'
     for update;
  if found and v_payment.stripe_checkout_session_id is null
     and coalesce(v_payment.expires_at, now()) < now() + interval '30 minutes 10 seconds' then
    -- Stripe no llegó a abrir la página y ya no admitiría esa caducidad. Nadie ha podido pagar ahí.
    update public.payments p set status = 'failed' where p.id = v_payment.id;
    v_payment := null;
  end if;

  if v_payment.id is null then
    insert into public.payments (registration_id, method, amount_cents, expires_at)
    values (v_registration.id, 'stripe', v_registration.price_cents,
      date_trunc('second',
        greatest(now() + interval '32 minutes', v_registration.hold_expires_at - interval '2 minutes')))
    returning * into v_payment;
    update public.registrations r
       set hold_expires_at = v_payment.expires_at + interval '2 minutes'
     where r.id = v_registration.id and r.hold_expires_at < v_payment.expires_at + interval '2 minutes';
  end if;

  return query select v_payment.id, v_payment.amount_cents,
    v_payment.stripe_checkout_session_id, v_payment.expires_at;
end $$;

-- Libera una reserva sin pagar. `p_closed_session_id` es la página de pago que el servidor acaba de
-- anular en Stripe: si hay otra abierta, no se libera, porque aún podría pagarse.
create function public.release_registration(p_token uuid, p_closed_session_id text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from public.registrations
   where access_token = p_token and status = 'pending_payment' for update;
  if not found then
    return false;
  end if;
  if exists (
    select 1 from public.payments
     where registration_id = v_id and status = 'pending' and stripe_checkout_session_id is not null
       and stripe_checkout_session_id is distinct from p_closed_session_id
  ) then
    raise exception 'payment_open' using errcode = 'P0001';
  end if;
  update public.payments set status = 'expired' where registration_id = v_id and status = 'pending';
  update public.registrations
     set status = 'cancelled', closed_at = now(), close_reason = 'released'
   where id = v_id;
  return true;
end $$;

-- Aplica un aviso de Stripe ya verificado, una sola vez. El evento se anota en la misma transacción:
-- si algo falla no queda nada a medias y Stripe lo reenvía.
--   p_paid: verdadero si la sesión está cobrada; falso si terminó sin cobro.
-- Devuelve: duplicate, unknown_session, confirmed, paid_without_place, already_paid o closed.
create function public.apply_stripe_checkout_event(
  p_event_id text, p_event_type text, p_session_id text, p_paid boolean,
  p_payment_intent_id text, p_amount_cents integer, p_currency text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_registration public.registrations;
  v_tournament public.tournaments;
  v_multiple boolean;
begin
  insert into public.stripe_events (id, type, processed_at) values (p_event_id, p_event_type, now())
  on conflict (id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  select * into v_payment from public.payments where stripe_checkout_session_id = p_session_id;
  if not found then
    return 'unknown_session';
  end if;

  -- Mismo orden de bloqueo que `create_pair_registration`: torneo, categoría e inscripción.
  select t.* into v_tournament
    from public.tournaments t
    join public.tournament_categories tc on tc.tournament_id = t.id
    join public.registrations r on r.tournament_category_id = tc.id
   where r.id = v_payment.registration_id
     for no key update of t;
  perform 1 from public.tournament_categories tc
    join public.registrations r on r.tournament_category_id = tc.id
   where r.id = v_payment.registration_id
     for update of tc;
  select * into v_registration from public.registrations where id = v_payment.registration_id for update;
  select * into v_payment from public.payments where id = v_payment.id for update;

  if not p_paid then
    update public.payments set status = 'expired' where id = v_payment.id and status = 'pending';
    return 'closed';
  end if;
  if v_payment.status in ('succeeded', 'partially_refunded', 'refunded') then
    return 'already_paid';
  end if;
  if p_amount_cents is distinct from v_payment.amount_cents or p_currency is distinct from v_payment.currency then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;

  -- El dinero ha entrado: se anota siempre, haya plaza o no.
  update public.payments
     set status = 'succeeded', paid_at = now(), stripe_payment_intent_id = p_payment_intent_id
   where id = v_payment.id;

  if v_registration.status = 'confirmed' then
    return 'already_paid';
  end if;

  if v_tournament.status = 'published' and (
    v_registration.status = 'pending_payment'
    or (v_registration.status = 'cancelled' and v_registration.close_reason = 'hold_expired')
  ) then
    select coalesce((tc.rules ->> 'allowMultipleCategories')::boolean,
                    (v_tournament.rules ->> 'allowMultipleCategories')::boolean, false)
      into v_multiple
      from public.tournament_categories tc where tc.id = v_registration.tournament_category_id;
    -- Con la reserva caducada, alguno de los dos ha podido inscribirse ya en otra categoría.
    if v_multiple or not exists (
      select 1
        from public.registration_players mine
        join public.registration_players other
          on other.player_id = mine.player_id and other.registration_id <> mine.registration_id
         and other.replaced_at is null
        join public.registrations r on r.id = other.registration_id
        join public.tournament_categories tc on tc.id = r.tournament_category_id
       where mine.registration_id = v_registration.id and mine.replaced_at is null
         and tc.tournament_id = v_tournament.id
         and private.occupies_place(r.status, r.hold_expires_at)
    ) then
      begin
        update public.registrations
           set status = 'confirmed', confirmed_at = now(), closed_at = null, close_reason = null
         where id = v_registration.id;
        return 'confirmed';
      exception
        -- Categoría llena, o jugador con otra pareja en esta misma categoría.
        when unique_violation then null;
        when raise_exception then
          if sqlerrm <> 'category_full' then raise; end if;
      end;
    end if;
  end if;

  -- Qué hacer con este cobro está sin decidir (PENDING_DECISIONS.md): lo resuelve la organización.
  update public.registrations
     set status = 'cancelled', closed_at = coalesce(closed_at, now()), close_reason = 'paid_without_place'
   where id = v_registration.id;
  return 'paid_without_place';
end $$;

revoke all on function public.start_stripe_payment(uuid),
  public.release_registration(uuid, text),
  public.apply_stripe_checkout_event(text, text, text, boolean, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.start_stripe_payment(uuid),
  public.release_registration(uuid, text),
  public.apply_stripe_checkout_event(text, text, text, boolean, text, integer, text)
  to service_role;
