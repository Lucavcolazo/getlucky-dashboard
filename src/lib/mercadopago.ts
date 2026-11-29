import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { darLicencia, normalizarMail, reembolsarPorPago, sincronizarSuscripcion } from './licencias';
import { config } from './config';
import { enviarCompraConfirmada } from './correo';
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
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('Falta MERCADOPAGO_ACCESS_TOKEN');
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) throw new ErrorMp(`Mercado Pago respondió ${res.status} en ${path}`, res.status);
  return res.json() as Promise<T>;
}

export interface EstadoToken {
  ok: boolean;
  /** por qué falló /users/me (token vencido, revocado, mal copiado) */
  motivo?: string;
  cuenta?: string;
  produccion?: boolean;
  /** ¿el token puede leer pagos? Es lo que necesita el webhook. */
  pagos?: { ok: true } | { ok: false; status: number; motivo: string };
}

/**
 * Estado real del Access Token, sin exponerlo:
 * 1. /users/me: si el token es válido y de quién es.
 * 2. /v1/payments/search: si puede leer los pagos de esa cuenta (lo que hace el webhook).
 * Así se distingue un 401 del token de un 401 de la notificación de prueba, que trae
 * un pago inventado (123456) que no es de tu cuenta.
 */
export async function verificarToken(): Promise<EstadoToken> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) return { ok: false, motivo: 'no está cargado' };
  const headers = { Authorization: `Bearer ${token}` };
  try {
    const res = await fetch(`${API}/users/me`, { headers, cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const motivo =
        res.status === 401
          ? 'Mercado Pago dice que no es válido (vencido, revocado o mal copiado)'
          : `Mercado Pago respondió ${res.status}${json?.message ? `: ${json.message}` : ''}`;
      return { ok: false, motivo };
    }
    const cuenta = [json.nickname, json.site_id].filter(Boolean).join(' · ') || `usuario ${json.id}`;
    // los tokens de prueba empiezan con TEST- o pertenecen a usuarios de prueba (nickname TEST...)
    const produccion = !token.startsWith('TEST-') && !String(json.nickname ?? '').toUpperCase().startsWith('TEST');

    const r2 = await fetch(`${API}/v1/payments/search?limit=1`, { headers, cache: 'no-store' });
    const pagos: EstadoToken['pagos'] = r2.ok
      ? { ok: true }
      : {
          ok: false,
          status: r2.status,
          motivo:
            r2.status === 401 || r2.status === 403
              ? 'el token no tiene permiso para leer pagos: usá el Access Token de producción de la misma aplicación donde configuraste el webhook'
              : `Mercado Pago respondió ${r2.status} al listar pagos`,
        };
    return { ok: true, cuenta, produccion, pagos };
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message : 'no se pudo conectar' };
  }
}

/** Referencia del pago: `slug:mail`. El slug no lleva ':' así que se separa por el primero. */
export const referenciaCompra = (slug: string, email: string) => `${slug}:${email}`;

/**
 * Referencia de una suscripción: `slug:<mail en base64url>`. Mercado Pago rechaza la '@'
 * en el external_reference de las suscripciones ("invalid or disallowed content").
 */
export const referenciaSuscripcion = (slug: string, email: string) => `${slug}:${Buffer.from(email).toString('base64url')}`;

function leerReferencia(ref: string | null | undefined) {
  const i = ref?.indexOf(':') ?? -1;
  if (!ref || i <= 0) return null;
  let email = ref.slice(i + 1);
  if (!email.includes('@')) {
    const decodificado = Buffer.from(email, 'base64url').toString('utf8');
    if (!decodificado.includes('@')) return null;
    email = decodificado;
  }
  return { app: ref.slice(0, i), email };
}

/**
 * Checkout de una compra: preferencia de Checkout Pro para UN comprador y UNA app.
 * El mail y la app viajan en metadata y external_reference: el webhook los toma de ahí
 * (no del mail de la cuenta de Mercado Pago de quien paga, que puede ser otro).
 * Las back_urls vuelven a la app con ?compra=exito|pendiente|error.
 * https://www.mercadopago.com.ar/developers/es/reference/preferences/_checkout_preferences/post
 */
export async function crearCheckout(datos: { slug: string; nombre: string; precio: number; moneda: string; url: string; email: string }) {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('Falta MERCADOPAGO_ACCESS_TOKEN');
  const volver = (estado: string) => {
    const u = new URL(datos.url);
    u.searchParams.set('compra', estado);
    return u.toString();
  };
  const res = await fetch(`${API}/checkout/preferences`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [
        {
          id: datos.slug,
          title: `${datos.nombre} · getLucky()`,
          description: 'Pago único. Te llega un mail con el acceso.',
          quantity: 1,
          unit_price: datos.precio,
          currency_id: datos.moneda,
        },
      ],
      payer: { email: datos.email },
      metadata: { email: datos.email, app: datos.slug },
      external_reference: referenciaCompra(datos.slug, datos.email),
      back_urls: { success: volver('exito'), pending: volver('pendiente'), failure: volver('error') },
      auto_return: 'approved',
      statement_descriptor: 'GETLUCKY',
    }),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message ?? `Mercado Pago respondió ${res.status}`);
  return json as { id: string; init_point: string };
}

/**
 * Checkout de una suscripción mensual para UN mail y UNA app: una suscripción sin plan,
 * pendiente hasta que la persona carga la tarjeta en Mercado Pago.
 * Como en el pago único, el mail y la app viajan en external_reference (`slug:mail`, con el
 * mail en base64url porque Mercado Pago no acepta la '@' acá) y el
 * webhook le da la licencia a ESE mail (el de la cuenta con la que entra a la app).
 * https://www.mercadopago.com.ar/developers/es/reference/subscriptions/_preapproval/post
 */
export async function crearSuscripcion(datos: { slug: string; nombre: string; precio: number; moneda: string; url: string; email: string }) {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('Falta MERCADOPAGO_ACCESS_TOKEN');
  const volver = new URL(datos.url);
  volver.searchParams.set('compra', 'exito');
  const res = await fetch(`${API}/preapproval`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reason: `${datos.nombre} · getLucky()`,
      payer_email: datos.email,
      external_reference: referenciaSuscripcion(datos.slug, datos.email),
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: datos.precio,
        currency_id: datos.moneda,
      },
      back_url: volver.toString(),
      status: 'pending',
    }),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message ?? `Mercado Pago respondió ${res.status}`);
  return json as { id: string; init_point: string };
}

/** Link donde el cliente se suscribe a un plan (para mandarlo por MD o ponerlo en la landing). */
export const linkSuscripcion = (planId: string) =>
  `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=${encodeURIComponent(planId)}`;

/**
 * Crea un plan de suscripción mensual en Mercado Pago.
 * https://www.mercadopago.com.ar/developers/es/reference/subscriptions/_preapproval_plan/post
 */
export async function crearPlan(datos: { nombre: string; precio: number; moneda: string; backUrl: string }) {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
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
  external_reference?: string | null;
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
  metadata?: { preapproval_id?: string; email?: string; app?: string; app_id?: string; app_slug?: string };
  external_reference?: string | null;
  operation_type?: string;
  additional_info?: { items?: { id?: string }[] };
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

/**
 * Alta o cambio de estado de una suscripción (preapproval).
 * App y mail salen de external_reference (lo que guardó /api/checkout); las
 * suscripciones viejas por link de plan caen al plan de la app y al mail de quien pagó.
 * Además de guardarla en suscripciones, pone al día la licencia en core.licencias:
 * es lo que mira la app para dejar entrar.
 */
export async function procesarSuscripcion(sb: SupabaseClient, id: string) {
  const p = await mp<Preapproval>(`/preapproval/${id}`);
  const nombre = [p.payer_first_name, p.payer_last_name].filter(Boolean).join(' ');
  const ref = leerReferencia(p.external_reference);
  const email = normalizarMail(ref?.email || p.payer_email || '') || null;
  const campos = 'id, slug, nombre, url, precio_mensual';
  const { data: app } = ref
    ? await sb.schema('core').from('apps').select(campos).eq('slug', ref.app).maybeSingle()
    : p.preapproval_plan_id
      ? await sb.schema('core').from('apps').select(campos).eq('mp_plan_id', p.preapproval_plan_id).maybeSingle()
      : { data: null };
  const cliente_id = await clientePorEmail(sb, email ?? undefined, nombre);

  if (!cliente_id || !app || !email) {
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
    const quien = nombre || email;
    const texto =
      estado === 'activa' ? `${quien} se suscribió a ${app.nombre}` : estado === 'cancelada' ? `${quien} canceló ${app.nombre}` : `${quien}: ${app.nombre} quedó ${estado}`;
    await sb.from('eventos').insert({ tipo: `suscripcion_${estado === 'activa' ? 'alta' : estado}`, fuente: 'mercadopago', descripcion: texto });
  }

  // La licencia: 'pendiente' (todavía no cargó la tarjeta) no cambia nada.
  if (estado === 'pendiente') return;
  const { resultado } = await sincronizarSuscripcion(sb, { email, app, preapprovalId: p.id, alDia: estado === 'activa' });
  if (resultado === 'cortada') await evento(sb, 'licencia_vencida', `${email}: se cortó ${app.nombre} (suscripción ${estado})`);
  if (resultado === 'creada' || resultado === 'reactivada') {
    try {
      await enviarCompraConfirmada({ email, nombreApp: app.nombre, urlApp: app.url ?? config.landingUrl });
    } catch (e) {
      const detalle = e instanceof Error ? e.message : String(e);
      console.error('[webhook mercadopago] mail de suscripción', e);
      await evento(sb, 'mail_error', `No pude mandar el mail de suscripción a ${email} (${app.nombre}): ${detalle}`).then(
        () => undefined,
        () => undefined,
      );
    }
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

/** Pago de una suscripción que llega como "payment" (solo con SUSCRIPCIONES_ACTIVAS). */
export async function procesarPagoSuscripcion(sb: SupabaseClient, idOPago: string | Payment) {
  const p = typeof idOPago === 'string' ? await mp<Payment>(`/v1/payments/${idOPago}`) : idOPago;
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

// ---------------------------------------------------------------------------
// Pago único: el modelo actual de las microapps
// ---------------------------------------------------------------------------

const esDeSuscripcion = (p: Payment) => Boolean(p.metadata?.preapproval_id) || p.operation_type === 'recurring_payment';

const appsCore = (sb: SupabaseClient) => sb.schema('core').from('apps');

/**
 * Qué app se compró y para qué mail. Primero metadata (lo que guardó /api/checkout),
 * después external_reference (`slug:mail`). Los links viejos del panel (sin mail en la
 * metadata) caen al mail de la cuenta que pagó, como último recurso.
 */
async function compraDelPago(sb: SupabaseClient, p: Payment) {
  const campos = 'id, slug, nombre, url';
  const ref = leerReferencia(p.external_reference);
  let email = p.metadata?.email || ref?.email || null;
  const slug = p.metadata?.app || ref?.app || p.metadata?.app_slug || null;

  let app: { id: string; slug: string; nombre: string; url: string | null } | null = null;
  if (slug) {
    const { data } = await appsCore(sb).select(campos).eq('slug', slug).maybeSingle();
    app = data;
  }
  // link de pago viejo: external_reference era el id de la app
  const idViejo = p.metadata?.app_id || (/^[0-9a-f-]{36}$/i.test(p.external_reference ?? '') ? p.external_reference : null);
  if (!app && idViejo) {
    const { data } = await appsCore(sb).select(campos).eq('id', idViejo).maybeSingle();
    app = data;
    if (app && !email) email = p.payer?.email ?? null;
  }
  return { app, email: email ? normalizarMail(email) : null, pareceNuestro: Boolean(slug || idViejo) };
}

const evento = (sb: SupabaseClient, tipo: string, descripcion: string, payload?: unknown) =>
  sb.from('eventos').insert({ tipo, fuente: 'mercadopago', descripcion, payload: payload ?? null });

/**
 * Notificación de un pago único. Idempotente: se puede recibir N veces el mismo pago.
 * 1. Busca el pago en Mercado Pago (la notificación solo trae el id).
 * 2. Lo guarda en pagos (upsert por mp_payment_id).
 * 3. Si está aprobado: toma mail y app de la metadata, crea o reutiliza el usuario, le da la
 *    licencia y le manda el mail de compra (si el mail falla, queda en Actividad).
 * 4. Si fue reembolsado o contracargado: marca la licencia como reembolsada.
 */
export async function procesarPagoUnico(sb: SupabaseClient, id: string, opciones: { suscripciones: boolean }) {
  const p = await mp<Payment>(`/v1/payments/${id}`);

  if (esDeSuscripcion(p)) {
    if (opciones.suscripciones) await procesarPagoSuscripcion(sb, p);
    return { ignorado: 'pago de suscripción' };
  }

  const pagoId = String(p.id);
  const estado = estadoPago(p.status);
  const { app, email, pareceNuestro } = await compraDelPago(sb, p);

  // La cuenta de Mercado Pago también recibe pagos que no son de las apps (cobros
  // personales, QR, etc.). Esos no se guardan: no son ventas. Solo se avisa si el pago
  // parece de un link de pago del panel (trae referencia) pero la app ya no existe.
  if (!app) {
    if (pareceNuestro && estado === 'aprobado') {
      const { data: avisado } = await sb.from('eventos').select('id').eq('tipo', 'pago_sin_app').ilike('descripcion', `%${pagoId}%`).limit(1);
      if (!avisado?.length) {
        await evento(sb, 'pago_sin_app', `Pago ${pagoId} aprobado de un link cuya app no encuentro: dale la licencia a mano desde Compradores.`, p);
      }
    }
    return { ignorado: 'no es de una app' };
  }

  const { data: previo } = await sb.from('pagos').select('estado').eq('mp_payment_id', pagoId).maybeSingle();
  const { error } = await sb.from('pagos').upsert(
    {
      mp_payment_id: pagoId,
      app_id: app.id,
      email,
      monto: p.transaction_amount,
      moneda: p.currency_id,
      estado,
      metodo: 'mercadopago',
      pagado_at: p.date_approved ?? p.date_created,
    },
    { onConflict: 'mp_payment_id' },
  );
  if (error) throw new Error(`No pude guardar el pago: ${error.message}`);
  const cambio = !previo || previo.estado !== estado;

  if (estado === 'aprobado') {
    if (!email) {
      if (cambio) await evento(sb, 'pago_sin_mail', `Pago ${pagoId} de ${app.nombre} aprobado sin mail en la compra: dale la licencia a mano.`);
      return { ignorado: 'sin mail' };
    }
    const { resultado } = await darLicencia(sb, { email, app, pagoId });
    if (resultado === 'creada' || resultado === 'reactivada') {
      await evento(sb, 'pago_aprobado', `${email} compró ${app.nombre}`);
      // Solo cuando la licencia es nueva: si el pago llega repetido (ya_existia) no se reenvía.
      // Si el mail falla no rompe el webhook: queda en Actividad.
      try {
        await enviarCompraConfirmada({ email, nombreApp: app.nombre, urlApp: app.url ?? config.landingUrl });
      } catch (e) {
        const detalle = e instanceof Error ? e.message : String(e);
        console.error('[webhook mercadopago] mail de compra', e);
        await evento(sb, 'mail_error', `No pude mandar el mail de compra a ${email} (${app.nombre}): ${detalle}`).then(
          () => undefined,
          () => undefined,
        );
      }
    } else if (resultado === 'ya_tenia_otra') {
      await evento(
        sb,
        'pago_duplicado',
        `${email} pagó ${app.nombre} pero ya tenía la licencia activa (pago ${pagoId}). Revisá si corresponde devolverlo.`,
      );
    }
    return { licencia: resultado };
  }

  if (estado === 'reembolsado') {
    const revocada = await reembolsarPorPago(sb, pagoId);
    if (cambio || revocada) {
      await evento(sb, 'pago_reembolsado', `Pago ${pagoId} de ${app.nombre} reembolsado${revocada ? ': licencia revocada' : ''}`);
    }
    return { reembolso: revocada };
  }

  if (cambio && estado === 'rechazado') {
    await evento(sb, 'pago_rechazado', `Pago rechazado de ${app.nombre}${email ? ` (${email})` : ''}`);
  }
  return { estado };
}
