-- getLucky() · panel de control
-- Pegá este archivo completo en Supabase > SQL Editor y ejecutalo una vez.
-- Después agregá tu mail a la tabla admins (última línea) y creá tu usuario en
-- Authentication > Users > Add user (con el mismo mail y una contraseña).
-- Después ejecutá los archivos de supabase/migrations/ en orden (002: pago único y licencias).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.admins (
  email text primary key
);

create table if not exists public.apps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nombre text not null,
  descripcion text not null default '',
  precio_mensual numeric(12, 2) not null default 0,
  moneda text not null default 'ARS',
  estado text not null default 'borrador'
    check (estado in ('borrador', 'proximamente', 'disponible', 'pausada')),
  url text,
  -- id del plan de suscripción en Mercado Pago (preapproval_plan), si existe
  mp_plan_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  negocio text,
  email text,
  telefono text,
  instagram text,
  origen text not null default 'organico'
    check (origen in ('meta_ads', 'instagram', 'referido', 'organico', 'otro')),
  notas text,
  created_at timestamptz not null default now()
);

create unique index if not exists clientes_email_unico on public.clientes (lower(email)) where email is not null;

create table if not exists public.suscripciones (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  app_id uuid not null references public.apps (id) on delete restrict,
  estado text not null default 'activa'
    check (estado in ('pendiente', 'activa', 'pausada', 'cancelada')),
  precio_mensual numeric(12, 2) not null,
  inicio date not null default current_date,
  fin date,
  mp_preapproval_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.pagos (
  id uuid primary key default gen_random_uuid(),
  suscripcion_id uuid references public.suscripciones (id) on delete set null,
  cliente_id uuid references public.clientes (id) on delete set null,
  app_id uuid references public.apps (id) on delete set null,
  monto numeric(12, 2) not null,
  moneda text not null default 'ARS',
  estado text not null default 'aprobado'
    check (estado in ('aprobado', 'pendiente', 'rechazado', 'reembolsado')),
  metodo text not null default 'mercadopago'
    check (metodo in ('mercadopago', 'transferencia', 'efectivo', 'otro')),
  mp_payment_id text unique,
  pagado_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Registro de actividad: altas, bajas, pagos y notificaciones recibidas.
create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  fuente text not null default 'sistema'
    check (fuente in ('mercadopago', 'meta', 'manual', 'sistema')),
  descripcion text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists suscripciones_cliente_idx on public.suscripciones (cliente_id);
create index if not exists suscripciones_app_idx on public.suscripciones (app_id);
create index if not exists pagos_pagado_at_idx on public.pagos (pagado_at desc);
create index if not exists eventos_created_at_idx on public.eventos (created_at desc);

-- ---------------------------------------------------------------------------
-- Seguridad: solo los mails de la tabla admins pueden leer y escribir.
-- El webhook de Mercado Pago usa la service role key, que saltea estas reglas.
-- ---------------------------------------------------------------------------

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.admins enable row level security;
alter table public.apps enable row level security;
alter table public.clientes enable row level security;
alter table public.suscripciones enable row level security;
alter table public.pagos enable row level security;
alter table public.eventos enable row level security;

drop policy if exists "admin ve su fila" on public.admins;
create policy "admin ve su fila" on public.admins
  for select to authenticated using (public.es_admin());

do $$
declare t text;
begin
  foreach t in array array['apps', 'clientes', 'suscripciones', 'pagos', 'eventos'] loop
    execute format('drop policy if exists "solo admins" on public.%I', t);
    execute format(
      'create policy "solo admins" on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())',
      t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Tu acceso: reemplazá el mail y ejecutá esta línea.
-- ---------------------------------------------------------------------------
-- insert into public.admins (email) values ('tu-mail@ejemplo.com') on conflict do nothing;
