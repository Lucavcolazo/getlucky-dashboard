import 'server-only';
import { cache } from 'react';
import { isDemo } from './config';
import { datosDemo } from './demo';
import { supabaseServer } from './supabase/server';
import type { Datos, Licencia } from './types';

const n = (v: unknown) => Number(v ?? 0);

/** Todos los datos del panel. Un negocio chico entra cómodo en memoria. */
export const getDatos = cache(async (): Promise<Datos> => {
  if (isDemo) return datosDemo();

  const sb = await supabaseServer();
  const [apps, clientes, suscripciones, pagos, eventos, licencias] = await Promise.all([
    sb.schema('core').from('apps').select('*').order('created_at'),
    sb.from('clientes').select('*').order('created_at', { ascending: false }),
    sb.from('suscripciones').select('*'),
    sb.from('pagos').select('*').order('pagado_at', { ascending: false }),
    sb.from('eventos').select('id, tipo, fuente, descripcion, created_at').order('created_at', { ascending: false }).limit(200),
    // licencias con el mail del comprador (función de la migración 002, solo devuelve filas al admin)
    sb.rpc('licencias_panel'),
  ]);

  // Sin la migración 003 (core.apps) el panel sigue andando, pero avisa qué falta.
  const faltaCore = (e: { message: string } | null) => Boolean(e && /schema must be one of|does not exist|schema cache|Invalid schema/i.test(e.message));
  const sinApps = faltaCore(apps.error);
  const error = (sinApps ? null : apps.error) ?? clientes.error ?? suscripciones.error ?? pagos.error ?? eventos.error;
  if (error) throw new Error(`No se pudieron leer los datos: ${error.message}`);

  // Sin la migración 002 el panel sigue andando, pero avisa qué falta.
  const sinMigracion = licencias.error && /licencias_panel|schema cache|does not exist/i.test(licencias.error.message);
  if (licencias.error && !sinMigracion) throw new Error(`No se pudieron leer las licencias: ${licencias.error.message}`);

  return {
    apps: (apps.data ?? []).map((a) => ({
      ...a,
      precio: n(a.precio),
      tipo: a.tipo ?? 'unico',
      precio_mensual: n(a.precio_mensual),
    })),
    clientes: clientes.data ?? [],
    suscripciones: (suscripciones.data ?? []).map((s) => ({ ...s, precio_mensual: n(s.precio_mensual) })),
    pagos: (pagos.data ?? []).map((p) => ({ ...p, monto: n(p.monto), email: p.email ?? null })),
    licencias: (licencias.data ?? []) as Licencia[],
    eventos: eventos.data ?? [],
    aviso: sinMigracion
      ? 'Falta ejecutar supabase/migrations/002_pago_unico.sql en el SQL Editor de Supabase.'
      : sinApps
        ? 'Falta ejecutar supabase/migrations/003_apps_y_checkout.sql en el SQL Editor de Supabase (crea core.apps).'
        : undefined,
  };
});
