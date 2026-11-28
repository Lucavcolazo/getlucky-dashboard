import 'server-only';
import { cache } from 'react';
import { isDemo } from './config';
import { datosDemo } from './demo';
import { supabaseServer } from './supabase/server';
import type { Datos } from './types';

const n = (v: unknown) => Number(v ?? 0);

/** Todos los datos del panel. Un negocio chico entra cómodo en memoria. */
export const getDatos = cache(async (): Promise<Datos> => {
  if (isDemo) return datosDemo();

  const sb = await supabaseServer();
  const [apps, clientes, suscripciones, pagos, eventos] = await Promise.all([
    sb.from('apps').select('*').order('created_at'),
    sb.from('clientes').select('*').order('created_at', { ascending: false }),
    sb.from('suscripciones').select('*'),
    sb.from('pagos').select('*').order('pagado_at', { ascending: false }),
    sb.from('eventos').select('id, tipo, fuente, descripcion, created_at').order('created_at', { ascending: false }).limit(200),
  ]);

  const error = apps.error ?? clientes.error ?? suscripciones.error ?? pagos.error ?? eventos.error;
  if (error) throw new Error(`No se pudieron leer los datos: ${error.message}`);

  return {
    apps: (apps.data ?? []).map((a) => ({ ...a, precio_mensual: n(a.precio_mensual) })),
    clientes: clientes.data ?? [],
    suscripciones: (suscripciones.data ?? []).map((s) => ({ ...s, precio_mensual: n(s.precio_mensual) })),
    pagos: (pagos.data ?? []).map((p) => ({ ...p, monto: n(p.monto) })),
    eventos: eventos.data ?? [],
  };
});
