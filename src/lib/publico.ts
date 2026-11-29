import 'server-only';
import { createHmac } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './supabase/admin';

// Lo común de las rutas públicas que llaman las microapps (/api/checkout y
// /api/estado-compra): CORS solo para las apps registradas y límite de consultas por IP.

/** Cliente service_role, o null si el servidor no tiene Supabase configurado. */
export function adminOpcional() {
  try {
    return supabaseAdmin();
  } catch {
    return null;
  }
}

export const sinConfigurar = () => NextResponse.json({ error: 'servicio no disponible' }, { status: 503 });

export const MAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SLUG_VALIDO = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Orígenes permitidos: el de cada app registrada en core.apps (su url), más los de
 * CHECKOUT_ORIGENES_EXTRA (separados por coma), para probar una app en localhost.
 */
export async function origenesPermitidos(sb: SupabaseClient) {
  const { data } = await sb.schema('core').from('apps').select('url').not('url', 'is', null);
  const origenes = new Set<string>();
  for (const { url } of data ?? []) {
    try {
      origenes.add(new URL(url).origin);
    } catch {
      // url mal cargada: se ignora
    }
  }
  for (const extra of (process.env.CHECKOUT_ORIGENES_EXTRA ?? '').split(',')) {
    if (extra.trim()) origenes.add(extra.trim().replace(/\/$/, ''));
  }
  return origenes;
}

function encabezadosCors(origen: string | null, permitidos: Set<string>) {
  const h = new Headers({ Vary: 'Origin' });
  if (origen && permitidos.has(origen)) {
    h.set('Access-Control-Allow-Origin', origen);
    h.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    h.set('Access-Control-Allow-Headers', 'Content-Type');
    h.set('Access-Control-Max-Age', '600');
  }
  return h;
}

/** Respuesta JSON con los encabezados CORS que correspondan al origen del pedido. */
export function responder(req: NextRequest, permitidos: Set<string>, cuerpo: unknown, status = 200) {
  return NextResponse.json(cuerpo, { status, headers: encabezadosCors(req.headers.get('origin'), permitidos) });
}

/** Preflight (OPTIONS): 204 con CORS si el origen es una app registrada, 403 si no. */
export function preflight(req: NextRequest, permitidos: Set<string>) {
  const origen = req.headers.get('origin');
  const ok = Boolean(origen && permitidos.has(origen));
  return new NextResponse(null, { status: ok ? 204 : 403, headers: encabezadosCors(origen, permitidos) });
}

/** Un pedido que viene de un navegador con un origen que no es de una app se rechaza. */
export const origenRechazado = (req: NextRequest, permitidos: Set<string>) => {
  const origen = req.headers.get('origin');
  return Boolean(origen && !permitidos.has(origen));
};

function ipDe(req: NextRequest) {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-nf-client-connection-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'sin-ip'
  );
}

/**
 * ¿Esta IP sigue dentro del límite para esta ruta? Cuenta en Supabase (los Workers de
 * Cloudflare no comparten memoria entre sí). La IP se guarda como hash, nunca en texto plano.
 * Cada límite es [máximo de consultas, ventana en segundos].
 */
export async function dentroDelLimite(
  sb: SupabaseClient,
  req: NextRequest,
  ruta: string,
  limites: [number, number][],
  siFalla: 'pasar' | 'frenar',
) {
  const clave = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'getlucky')
    .update(`${ruta}:${ipDe(req)}`)
    .digest('hex');
  for (const [maximo, segundos] of limites) {
    const { data, error } = await sb.schema('core').rpc('contar_consulta', {
      p_clave: `${clave}:${segundos}`,
      p_maximo: maximo,
      p_segundos: segundos,
    });
    // Si el contador falla (por ejemplo, falta la migración 003): el checkout deja pasar
    // para no trabar una compra; el estado de compra frena, para que no sirva para
    // averiguar mails. El error queda en los logs del Worker.
    if (error) {
      console.error(`[${ruta}] límite de consultas:`, error.message);
      return siFalla === 'pasar';
    }
    if (data === false) return false;
  }
  return true;
}
