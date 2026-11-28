import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EstadoPago, EstadoSuscripcion } from './types';

const API = 'https://api.mercadopago.com';

/** Error de la API de Mercado Pago, con el código HTTP (404 = el recurso no existe). */
export class ErrorMp extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function mp<T>(path: string): Promise<T> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new Error('Falta MERCADOPAGO_ACCESS_TOKEN');
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) throw new ErrorMp(`Mercado Pago respondió ${res.status} en ${path}`, res.status);
  return res.json() as Promise<T>;
}

/**
 * Verifica el Access Token preguntándole a Mercado Pago de quién es.
 * Devuelve la cuenta (apodo y país) o el motivo del rechazo. No expone el token.
 */
export async function verificarToken(): Promise<
  { ok: true; cuenta: string; produccion: boolean } | { ok: false; motivo: string }
> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) return { ok: false, motivo: 'no está cargado' };
  try {
    const res = await fetch(`${API}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 300 },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, motivo: `Mercado Pago respondió ${res.status}${json?.message ? `: ${json.message}` : ''}` };
    const cuenta = [json.nickname, json.site_id].filter(Boolean).join(' · ') || `usuario ${json.id}`;
    // los tokens de prueba empiezan con TEST- o pertenecen a usuarios de prueba (nickname TEST...)
    const produccion = !token.startsWith('TEST-') && !String(json.nickname ?? '').toUpperCase().startsWith('TEST');
    return { ok: true, cuenta, produccion };
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message : 'no se pudo conectar' };
  }
}

/** Link donde el cliente se suscribe a un plan (para mandarlo por MD o ponerlo en la landing). */
export const linkSuscripcion = (planId: string) =>
  `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=${encodeURIComponent(planId)}`;

/**
 * Crea un plan de suscripción mensual en Mercado Pago.
 * https://www.mercadopago.com.ar/developers/es/reference/subscriptions/_preapproval_plan/post
 */
export async function crearPlan(datos: { nombre: string; precio: number; moneda: string; backUrl: string }) {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new Error('Falta MERCADOPAGO_ACCESS_TOKEN');
  const res = await fetch(`${API}/preapproval_plan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reason: `${datos.nombre} · getLucky()`,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: datos.precio,
        currency_id: datos.moneda,
      },
      back_url: datos.backUrl,
    }),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message ?? `Mercado Pago respondió ${res.status}`);
  return json as { id: string; init_point?: string };
}

/**
 * Verifica la firma x-signature de la notificación.
 * https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
 */
export function firmaValida(headers: Headers, dataId: string | null) {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return false;
  const firma = headers.get('x-signature') ?? '';
  const requestId = headers.get('x-request-id') ?? '';
  const partes = Object.fromEntries(firma.split(',').map((p) => p.trim().split('=') as [string, string]));
  if (!partes.ts || !partes.v1) return false;

  const id = dataId && /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  let manifiesto = '';
  if (id) manifiesto += `id:${id};`;
  if (requestId) manifiesto += `request-id:${requestId};`;
  manifiesto += `ts:${partes.ts};`;

  const esperado = createHmac('sha256', secret).update(manifiesto).digest('hex');
  const a = Buffer.from(esperado);
  const b = Buffer.from(partes.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

const estadoSuscripcion = (s: string): EstadoSuscripcion =>
  s === 'authorized' ? 'activa' : s === 'paused' ? 'pausada' : s === 'cancelled' ? 'cancelada' : 'pendiente';

const estadoPago = (s: string): EstadoPago =>
  s === 'approved' || s === 'authorized' || s === 'processed'
    ? 'aprobado'
    : s === 'refunded' || s === 'charged_back'
      ? 'reembolsado'
      : s === 'rejected' || s === 'cancelled'
        ? 'rechazado'
        : 'pendiente';

interface Preapproval {
  id: string;
  payer_email?: string;
  payer_first_name?: string;
  payer_last_name?: string;
  status: string;
  preapproval_plan_id?: string;
  reason?: string;
  date_created: string;
  auto_recurring?: { transaction_amount?: number };
}

interface AuthorizedPayment {
  id: number | string;
  preapproval_id: string;
  transaction_amount: number;
  currency_id: string;
  status: string;
  date_created: string;
  debit_date?: string;
  payment?: { id: number | string; status: string };
}

interface Payment {
  id: number | string;
  status: string;
  transaction_amount: number;
  currency_id: string;
  date_approved?: string;
  date_created: string;
  description?: string;
  payer?: { email?: string; first_name?: string; last_name?: string };
  metadata?: { preapproval_id?: string };
}

async function clientePorEmail(sb: SupabaseClient, email: string | undefined, nombre: string) {
  if (!email) return null;
  const { data: existe } = await sb.from('clientes').select('id').ilike('email', email).maybeSingle();
  if (existe) return existe.id as string;
  const { data, error } = await sb
    .from('clientes')
    .insert({ nombre: nombre || email, email, origen: 'otro' })
    .select('id')
    .single();
  if (error) throw error;
  await sb.from('eventos').insert({ tipo: 'cliente_nuevo', fuente: 'mercadopago', descripcion: `${nombre || email} se sumó como cliente` });
  return data.id as string;
}

/** Alta o cambio de estado de una suscripción (preapproval). */
export async function procesarSuscripcion(sb: SupabaseClient, id: string) {
  const p = await mp<Preapproval>(`/preapproval/${id}`);
  const nombre = [p.payer_first_name, p.payer_last_name].filter(Boolean).join(' ');
  const cliente_id = await clientePorEmail(sb, p.payer_email, nombre);
  const { data: app } = p.preapproval_plan_id
    ? await sb.from('apps').select('id, nombre, precio_mensual').eq('mp_plan_id', p.preapproval_plan_id).maybeSingle()
    : { data: null };

  if (!cliente_id || !app) {
    await sb.from('eventos').insert({
      tipo: 'suscripcion_sin_asignar',
      fuente: 'mercadopago',
      descripcion: `Suscripción ${p.id} sin ${!app ? 'app (cargá el plan de Mercado Pago en la app)' : 'mail del cliente'}`,
      payload: p,
    });
    return;
  }

  const estado = estadoSuscripcion(p.status);
  const { data: previa } = await sb.from('suscripciones').select('id, estado').eq('mp_preapproval_id', p.id).maybeSingle();
  await sb.from('suscripciones').upsert(
    {
      cliente_id,
      app_id: app.id,
      estado,
      precio_mensual: p.auto_recurring?.transaction_amount ?? app.precio_mensual,
      inicio: p.date_created.slice(0, 10),
      fin: estado === 'cancelada' ? new Date().toISOString().slice(0, 10) : null,
      mp_preapproval_id: p.id,
    },
    { onConflict: 'mp_preapproval_id' },
  );

  if (!previa || previa.estado !== estado) {
    const quien = nombre || p.payer_email;
    const texto =
      estado === 'activa' ? `${quien} se suscribió a ${app.nombre}` : estado === 'cancelada' ? `${quien} canceló ${app.nombre}` : `${quien}: ${app.nombre} quedó ${estado}`;
    await sb.from('eventos').insert({ tipo: `suscripcion_${estado === 'activa' ? 'alta' : estado}`, fuente: 'mercadopago', descripcion: texto });
  }
}

async function guardarPago(
  sb: SupabaseClient,
  datos: { mpId: string; monto: number; moneda: string; estado: EstadoPago; fecha: string; preapprovalId?: string; email?: string; nombre?: string },
) {
  let suscripcion: { id: string; cliente_id: string; app_id: string } | null = null;
  if (datos.preapprovalId) {
    const { data } = await sb.from('suscripciones').select('id, cliente_id, app_id').eq('mp_preapproval_id', datos.preapprovalId).maybeSingle();
    suscripcion = data;
  }
  const cliente_id = suscripcion?.cliente_id ?? (await clientePorEmail(sb, datos.email, datos.nombre ?? ''));

  const { data: previo } = await sb.from('pagos').select('estado').eq('mp_payment_id', datos.mpId).maybeSingle();
  await sb.from('pagos').upsert(
    {
      mp_payment_id: datos.mpId,
      suscripcion_id: suscripcion?.id ?? null,
      cliente_id,
      app_id: suscripcion?.app_id ?? null,
      monto: datos.monto,
      moneda: datos.moneda,
      estado: datos.estado,
      metodo: 'mercadopago',
      pagado_at: datos.fecha,
    },
    { onConflict: 'mp_payment_id' },
  );

  if (!previo || previo.estado !== datos.estado) {
    await sb.from('eventos').insert({
      tipo: datos.estado === 'aprobado' ? 'pago_aprobado' : `pago_${datos.estado}`,
      fuente: 'mercadopago',
      descripcion: `Pago ${datos.estado} por $${datos.monto.toLocaleString('es-AR')}${datos.nombre ? ` de ${datos.nombre}` : ''}`,
    });
  }
}

/** Cobro mensual de una suscripción. */
export async function procesarCobroSuscripcion(sb: SupabaseClient, id: string) {
  const a = await mp<AuthorizedPayment>(`/authorized_payments/${id}`);
  await guardarPago(sb, {
    mpId: String(a.payment?.id ?? `ap-${a.id}`),
    monto: a.transaction_amount,
    moneda: a.currency_id,
    estado: estadoPago(a.payment?.status ?? a.status),
    fecha: a.debit_date ?? a.date_created,
    preapprovalId: a.preapproval_id,
  });
}

/** Pago suelto (por ejemplo, un link de pago). */
export async function procesarPago(sb: SupabaseClient, id: string) {
  const p = await mp<Payment>(`/v1/payments/${id}`);
  await guardarPago(sb, {
    mpId: String(p.id),
    monto: p.transaction_amount,
    moneda: p.currency_id,
    estado: estadoPago(p.status),
    fecha: p.date_approved ?? p.date_created,
    preapprovalId: p.metadata?.preapproval_id,
    email: p.payer?.email,
    nombre: [p.payer?.first_name, p.payer?.last_name].filter(Boolean).join(' '),
  });
}
