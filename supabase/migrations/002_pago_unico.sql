-- getLucky() · 002 · pago único y licencias
-- Ejecutalo una vez en Supabase > SQL Editor, después de schema.sql. Se puede
-- volver a correr sin romper nada.
--
-- Después, en el panel de Supabase:
--   1. Settings > API > Exposed schemas: agregá "core" (lo usan el webhook y las microapps).
--   2. Authentication > URL Configuration > Redirect URLs: agregá la URL de cada microapp
--      (la invitación por mail lleva ahí).
--   3. Authentication > Sign In / Providers: desactivá "Allow new users to sign up".
--      Las invitaciones siguen funcionando.

-- ---------------------------------------------------------------------------
-- Licencias (getlucky-decisiones.md, sección 3)
-- ---------------------------------------------------------------------------

create schema if not exists core;
grant usage on schema core to anon, authenticated, service_role;

create table if not exists core.licencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  app text not null,               -- slug de la app: 'presupuestos', 'costeo', etc.
  comprada_el timestamptz default now(),
  pago_id text,                    -- id del pago de Mercado Pago (vacío si la diste a mano)
  estado text default 'activa',    -- activa | reembolsada
  unique (user_id, app)
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'licencias_estado_valido') then
    alter table core.licencias
      add constraint licencias_estado_valido check (estado in ('activa', 'reembolsada'));
  end if;
end $$;

-- El mismo pago nunca crea dos licencias. Los NULL (licencias dadas a mano) no chocan entre sí.
create unique index if not exists licencias_pago_id_unico on core.licencias (pago_id);
create index if not exists licencias_app_idx on core.licencias (app);

alter table core.licencias enable row level security;

drop policy if exists "cada usuario ve sus licencias" on core.licencias;
create policy "cada usuario ve sus licencias" on core.licencias
  for select to authenticated using (user_id = (select auth.uid()));
-- Las altas, reactivaciones y reembolsos los hace solo el servidor con service_role.

revoke all on core.licencias from anon, authenticated;
grant select on core.licencias to authenticated;
grant all on core.licencias to service_role;

-- Buscar un usuario de Auth por mail (para no invitar dos veces al mismo).
-- Solo la puede ejecutar el servidor.
create or replace function core.usuario_por_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function core.usuario_por_email(text) from public, anon, authenticated;
grant execute on function core.usuario_por_email(text) to service_role;

-- Lectura para el panel: licencias con el mail del comprador. Devuelve filas solo
-- si quien la llama es admin; para cualquier otro usuario devuelve vacío.
create or replace function public.licencias_panel()
returns table (
  id uuid,
  user_id uuid,
  email text,
  app text,
  comprada_el timestamptz,
  pago_id text,
  estado text
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.user_id, u.email::text, l.app, l.comprada_el, l.pago_id, l.estado
  from core.licencias l
  join auth.users u on u.id = l.user_id
  where public.es_admin()
  order by l.comprada_el desc;
$$;

revoke all on function public.licencias_panel() from public, anon;
grant execute on function public.licencias_panel() to authenticated;

-- ---------------------------------------------------------------------------
-- Apps: precio de pago único y link de pago de Mercado Pago
-- (precio_mensual y mp_plan_id quedan para las apps por suscripción)
-- ---------------------------------------------------------------------------

alter table public.apps add column if not exists precio numeric(12, 2) not null default 0;
alter table public.apps add column if not exists tipo text not null default 'unico';
alter table public.apps add column if not exists mp_preference_id text;
alter table public.apps add column if not exists mp_link_pago text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'apps_tipo_valido') then
    alter table public.apps add constraint apps_tipo_valido check (tipo in ('unico', 'mensual'));
  end if;
end $$;

-- las apps que ya tenían precio mensual arrancan con ese mismo número como precio único
update public.apps set precio = precio_mensual where precio = 0 and precio_mensual > 0;

-- ---------------------------------------------------------------------------
-- Pagos: el mail del comprador (los pagos únicos no tienen cliente ni suscripción)
-- ---------------------------------------------------------------------------

alter table public.pagos add column if not exists email text;
create index if not exists pagos_email_idx on public.pagos (lower(email));
