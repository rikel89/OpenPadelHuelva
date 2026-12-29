-- Resultados en directo: cada cambio público de un torneo avisa a las páginas abiertas para que se
-- vuelvan a cargar. El aviso no lleva datos: cada página los pide después con sus propios permisos.

create function private.announce_change(p_tournament_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'cambio', 'torneo:' || p_tournament_id, true);
exception when others then
  -- Un fallo del directo nunca impide guardar un resultado.
  raise warning 'announce_change: %', sqlerrm;
end $$;

create function private.announce_draw() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce_change(tc.tournament_id)
     from public.tournament_categories tc where tc.id = new.tournament_category_id;
  return null;
end $$;

create function private.announce_tournament() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.announce_change(new.id);
  return null;
end $$;

revoke all on function private.announce_change(uuid), private.announce_draw(),
  private.announce_tournament() from public;

-- Guardar un resultado sube la versión del cuadro, y guardar un horario, la del torneo: un aviso por
-- operación, aunque cambien muchos partidos.
create trigger announce_change after update on public.draws
  for each row when (new.status = 'published'
    and (old.version is distinct from new.version or old.status is distinct from new.status))
  execute function private.announce_draw();

create trigger announce_change after update on public.tournaments
  for each row when (new.status <> 'draft' and (
    old.schedule_version is distinct from new.schedule_version
    or old.status is distinct from new.status
    or old.draws_public is distinct from new.draws_public
    or old.pairs_public is distinct from new.pairs_public))
  execute function private.announce_tournament();

-- Cualquiera puede escuchar, también sin cuenta. Sin permiso de escritura, nadie puede enviar avisos.
create policy "escuchar cambios de torneos" on realtime.messages for select to anon, authenticated
  using (extension = 'broadcast' and (select realtime.topic()) like 'torneo:%');
