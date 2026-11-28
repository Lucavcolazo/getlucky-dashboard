-- getLucky() · 003 · catálogo de apps en core y checkout por comprador
-- Ejecutalo una vez en Supabase > SQL Editor, después de 002. Se puede volver a correr.
--
-- Qué hace:
--   1. Crea core.apps (el catálogo que usan el checkout, el webhook y las microapps)
--      y copia las apps que ya tenías en public.apps, con los mismos ids.
--   2. Carga la primera app: presupuestos (inactiva hasta que le pongas precio y link).
--   3. Pagos, suscripciones y licencias pasan a apuntar a core.apps.
--   4. Crea el contador para limitar consultas por IP (checkout y estado de compra).
--
-- public.apps queda sin uso. Cuando confirmes que core.apps tiene todo, podés borrarla:
--   drop table public.apps;

-- ---------------------------------------------------------------------------
-- 1. core.apps
-- ---------------------------------------------------------------------------

create table if not exists core.apps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre text not null,
  descripcion text not null default '',
  precio numeric(12, 2) not null default 0 check (precio >= 0),
  moneda text not null default 'ARS',
  url text,                         -- link de la app: back_urls del checkout, CORS y mail de compra
  activa boolean not null default false,
  -- para las apps por suscripción (apagadas con SUSCRIPCIONES_ACTIVAS)
  tipo text not null default 'unico' check (tipo in ('unico', 'mensual')),
  precio_mensual numeric(12, 2) not null default 0,
  mp_plan_id text unique,
  created_at timestamptz not null default now()
);

-- copia de public.apps (mismos ids, así los pagos viejos siguen apuntando bien)
do $$
begin
  if to_regclass('public.apps') is not null then
    insert into core.apps (id, slug, nombre, descripcion, precio, moneda, url, activa, tipo, precio_mensual, mp_plan_id, created_at)
    select id, slug, nombre, descripcion, precio, moneda, url, estado = 'disponible', tipo, precio_mensual, mp_plan_id, created_at
    from public.apps
    on conflict do nothing;
  end if;
end $$;

-- 2. la primera app
insert into core.apps (slug, nombre, descripcion)
values ('presupuestos', 'Presupuestos', 'Presupuestos prolijos en un minuto, listos para mandar.')
on conflict (slug) do nothing;

alter table core.apps enable row level security;

-- Cualquiera puede ver las apps activas (nombre y precio son públicos: los usan las microapps y la landing).
drop policy if exists "apps activas a la vista" on core.apps;
create policy "apps activas a la vista" on core.apps
  for select to anon, authenticated using (activa);

-- El admin ve y edita todas desde el panel.
drop policy if exists "admin edita apps" on core.apps;
create policy "admin edita apps" on core.apps
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

grant select on core.apps to anon, authenticated;
grant insert, update, delete on core.apps to authenticated;
grant all on core.apps to service_role;

-- ---------------------------------------------------------------------------
-- 3. Referencias a core.apps
-- ---------------------------------------------------------------------------

alter table public.pagos drop constraint if exists pagos_app_id_fkey;
alter table public.pagos
  add constraint pagos_app_id_fkey foreign key (app_id) references core.apps (id) on delete set null;

alter table public.suscripciones drop constraint if exists suscripciones_app_id_fkey;
alter table public.suscripciones
  add constraint suscripciones_app_id_fkey foreign key (app_id) references core.apps (id) on delete restrict;

-- La licencia guarda el slug: si lo cambiás en el panel, se actualiza solo.
-- (not valid: no revisa licencias viejas, solo las nuevas.)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'licencias_app_fkey') then
    alter table core.licencias
      add constraint licencias_app_fkey foreign key (app) references core.apps (slug) on update cascade not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Límite de consultas por IP (la IP se guarda cifrada, nunca en texto plano)
-- ---------------------------------------------------------------------------

create table if not exists core.limite_consultas (
  clave text not null,              -- hash de ruta + IP
  ventana timestamptz not null,     -- inicio de la ventana de tiempo
  cuenta integer not null default 0,
  primary key (clave, ventana)
);

alter table core.limite_consultas enable row level security;
revoke all on core.limite_consultas from anon, authenticated;
grant all on core.limite_consultas to service_role;

-- Suma una consulta y devuelve true si sigue dentro del límite. Solo la usa el servidor.
create or replace function core.contar_consulta(p_clave text, p_maximo integer, p_segundos integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ventana timestamptz := to_timestamp(floor(extract(epoch from now()) / p_segundos) * p_segundos);
  v_cuenta integer;
begin
  insert into core.limite_consultas (clave, ventana, cuenta)
  values (p_clave, v_ventana, 1)
  on conflict (clave, ventana) do update set cuenta = core.limite_consultas.cuenta + 1
  returning cuenta into v_cuenta;

  -- limpieza de vez en cuando
  if random() < 0.02 then
    delete from core.limite_consultas where ventana < now() - interval '2 days';
  end if;

  return v_cuenta <= p_maximo;
end;
$$;

revoke all on function core.contar_consulta(text, integer, integer) from public, anon, authenticated;
grant execute on function core.contar_consulta(text, integer, integer) to service_role;
