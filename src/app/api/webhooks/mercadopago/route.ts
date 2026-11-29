import { NextResponse, type NextRequest } from 'next/server';
import { suscripcionesActivas } from '@/lib/config';
import { ErrorMp, firmaValida, procesarCobroSuscripcion, procesarPagoUnico, procesarSuscripcion } from '@/lib/mercadopago';
import { supabaseAdmin } from '@/lib/supabase/admin';

// Notificaciones de Mercado Pago. Configurá esta URL en
// Tus integraciones > tu aplicación > Webhooks, con el evento Pagos.
// (Planes y suscripciones solo si se prenden las suscripciones con SUSCRIPCIONES_ACTIVAS=true.)
//
// Es idempotente: Mercado Pago reintenta y puede mandar el mismo pago varias veces;
// la licencia se crea una sola vez (índice único en core.licencias.pago_id).

const TIPOS_SUSCRIPCION = ['subscription_preapproval', 'subscription_authorized_payment', 'subscription_preapproval_plan'];

export async function POST(req: NextRequest) {
  const url = req.nextUrl;
  const body = await req.json().catch(() => ({}));
  const tipo: string = body.type ?? url.searchParams.get('type') ?? body.topic ?? '';
  const dataId: string | null = url.searchParams.get('data.id') ?? body.data?.id?.toString() ?? null;

  // (a) La firma: que la notificación venga de verdad de Mercado Pago.
  if (!firmaValida(req.headers, dataId)) {
    return NextResponse.json({ error: 'firma inválida' }, { status: 401 });
  }
  if (!dataId) return NextResponse.json({ ok: true, ignorado: 'sin id' });

  if (TIPOS_SUSCRIPCION.includes(tipo) && !suscripcionesActivas) {
    return NextResponse.json({ ok: true, ignorado: `${tipo} (suscripciones desactivadas)` });
  }

  // Faltan variables: se avisa claro (solo llega acá quien tiene la firma, o sea Mercado Pago).
  const faltan = ['SUPABASE_SERVICE_ROLE_KEY', 'MERCADOPAGO_ACCESS_TOKEN'].filter((k) => !process.env[k]);
  if (faltan.length) {
    console.error('[webhook mercadopago] faltan variables:', faltan.join(', '));
    return NextResponse.json({ error: 'configuración incompleta', faltan }, { status: 500 });
  }

  let sb: ReturnType<typeof supabaseAdmin> | null = null;
  try {
    sb = supabaseAdmin();
    // Buscar el pago, tomar mail y app de la metadata, crear o reutilizar el usuario,
    // crear la licencia y mandar el mail de compra.
    if (tipo === 'payment') {
      const r = await procesarPagoUnico(sb, dataId, { suscripciones: suscripcionesActivas });
      return NextResponse.json({ ok: true, ...r });
    }
    if (tipo === 'subscription_preapproval') await procesarSuscripcion(sb, dataId);
    else if (tipo === 'subscription_authorized_payment') await procesarCobroSuscripcion(sb, dataId);
    else return NextResponse.json({ ok: true, ignorado: tipo });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const prueba = body.live_mode === false;

    // Firma válida pero Mercado Pago no encuentra el pago: es la notificación de prueba del
    // panel de Mercado Pago, que trae un id inventado (123456) que no es de tu cuenta. Para
    // esos ids Mercado Pago responde 404 o 401 aunque el token esté bien. Se registra y se
    // responde OK. El estado real del token (y si puede leer pagos) se ve en Conexiones.
    if (e instanceof ErrorMp && (e.status === 404 || (prueba && e.status >= 400 && e.status < 500))) {
      await sb?.from('eventos').insert({
        tipo: 'notificacion_prueba',
        fuente: 'mercadopago',
        descripcion: `Notificación de prueba recibida (${tipo || 'sin tipo'} ${dataId}): la firma es válida. Mercado Pago respondió ${e.status} al buscar el pago inventado, es lo esperado.`,
      });
      return NextResponse.json({ ok: true, prueba: true });
    }

    console.error('[webhook mercadopago]', e);
    const detalle = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : 'error desconocido';
    // queda en la actividad del panel para verlo sin entrar a los logs de Cloudflare
    await sb
      ?.from('eventos')
      .insert({ tipo: 'webhook_error', fuente: 'mercadopago', descripcion: `Error del webhook (${tipo} ${dataId}): ${detalle}` })
      .then(
        () => undefined,
        () => undefined,
      );
    // 500 para que Mercado Pago reintente más tarde (es idempotente, no duplica nada)
    return NextResponse.json({ error: 'no se pudo procesar', detalle }, { status: 500 });
  }
}
