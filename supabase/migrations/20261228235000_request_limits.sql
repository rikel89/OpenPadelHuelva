-- Límite de envíos por conexión: evita que un programa llene los torneos con parejas falsas.
-- La conexión se guarda como un código, nunca como dirección IP, y se borra al cabo de un día.
create table private.request_attempts (
  action text not null,
  client_key text not null,
  attempted_at timestamptz not null default now()
);
create index request_attempts_client_idx
  on private.request_attempts (action, client_key, attempted_at);
create index request_attempts_attempted_at_idx on private.request_attempts (attempted_at);

-- Anota un intento y dice si cabe en los límites. Un intento rechazado no cuenta: así, quien
-- insiste no alarga su propia espera.
create function public.allow_request(
  p_action text, p_client_key text, p_max_per_hour integer, p_max_per_day integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_hour integer;
  v_day integer;
begin
  -- Los envíos simultáneos de una misma conexión se cuentan de uno en uno.
  perform pg_advisory_xact_lock(hashtextextended(p_action || ':' || p_client_key, 0));

  delete from private.request_attempts where attempted_at <= now() - interval '1 day';

  select count(*) filter (where attempted_at > now() - interval '1 hour'), count(*)
    into v_hour, v_day
    from private.request_attempts
   where action = p_action and client_key = p_client_key;
  if v_hour >= p_max_per_hour or v_day >= p_max_per_day then
    return false;
  end if;

  insert into private.request_attempts (action, client_key) values (p_action, p_client_key);
  return true;
end $$;

revoke all on private.request_attempts from public;
revoke all on function public.allow_request(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.allow_request(text, text, integer, integer) to service_role;
