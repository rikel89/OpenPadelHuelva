-- Cada llamada reserva un solo aviso. Con `in (select ... limit 1 for update skip locked)` Postgres podía
-- repetir la subconsulta y reservar dos: el segundo no se enviaba hasta pasados cinco minutos.
create or replace function public.claim_email()
returns table (id uuid, kind public.email_kind, payload jsonb, email text, first_name text)
language plpgsql security definer set search_path = '' as $$
begin
  update public.email_messages e
     set status = case when e.expires_at <= now() then 'skipped' else 'failed' end::public.email_status
   where e.status in ('pending', 'sending') and e.next_attempt_at <= now()
     and (e.expires_at <= now() or e.attempts >= 6);

  return query
    with claimed as (
      update public.email_messages e
         set status = 'sending', attempts = e.attempts + 1, next_attempt_at = now() + interval '5 minutes'
       where e.id = (
         select q.id from public.email_messages q
          where q.status in ('pending', 'sending') and q.next_attempt_at <= now()
          order by q.seq limit 1
            for update skip locked)
      returning e.id, e.kind, e.payload, e.player_id
    )
    select c.id, c.kind, c.payload, pp.email, pp.first_name
      from claimed c join public.player_private pp on pp.player_id = c.player_id;
end $$;
