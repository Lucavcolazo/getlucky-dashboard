import { NextResponse, type NextRequest } from 'next/server';
import { ErrorMp, firmaValida, procesarCobroSuscripcion, procesarPago, procesarSuscripcion } from '@/lib/mercadopago';
import { supabaseAdmin } from '@/lib/supabase/admin';

// Notificaciones de Mercado Pago. Configurá esta URL en
// Tus integraciones > tu aplicación > Webhooks, con los eventos:
// Pagos, Planes y suscripciones.
export async function POST(req: NextRequest) {
  const url = req.nextUrl;
  const body = await req.json().catch(() => ({}));
  const tipo: string = body.type ?? url.searchParams.get('type') ?? body.topic ?? '';
  const dataId: string | null = url.searchParams.get('data.id') ?? body.data?.id?.toString() ?? null;

  if (!firmaValida(req.headers, dataId)) {
    return NextResponse.json({ error: 'firma inválida' }, { status: 401 });
  }
  if (!dataId) return NextResponse.json({ ok: true, ignorado: 'sin id' });

  // Faltan variables: se avisa claro (solo llega acá quien tiene la firma, o sea Mercado Pago).
  const faltan = ['SUPABASE_SERVICE_ROLE_KEY', 'MERCADOPAGO_ACCESS_TOKEN'].filter((k) => !process.env[k]);
  if (faltan.length) {
    console.error('[webhook mercadopago] faltan variables:', faltan.join(', '));
    return NextResponse.json({ error: 'configuración incompleta', faltan }, { status: 500 });
  }

  let sb: ReturnType<typeof supabaseAdmin> | null = null;
  try {
    sb = supabaseAdmin();
    if (tipo === 'subscription_preapproval') await procesarSuscripcion(sb, dataId);
    else if (tipo === 'subscription_authorized_payment') await procesarCobroSuscripcion(sb, dataId);
    else if (tipo === 'payment') await procesarPago(sb, dataId);
    else return NextResponse.json({ ok: true, ignorado: tipo });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const prueba = body.live_mode === false;

    // Firma válida pero Mercado Pago no encuentra el recurso: es la notificación de prueba
    // (trae un id inventado como 123456). Se registra y se responde OK.
    if (e instanceof ErrorMp && (e.status === 404 || (prueba && e.status >= 400 && e.status < 500))) {
      // El pago de prueba no es de tu cuenta, así que Mercado Pago puede responder 404 o 401.
      // El estado real del token se ve en Conexiones.
      const aviso = e.status === 404 ? '' : ` Mercado Pago respondió ${e.status} al buscar el pago de prueba; el estado del token se ve en Conexiones.`;
      await sb?.from('eventos').insert({
        tipo: 'notificacion_prueba',
        fuente: 'mercadopago',
        descripcion: `Notificación de prueba recibida (${tipo || 'sin tipo'} ${dataId}): la firma es válida.${aviso}`,
      });
      return NextResponse.json({ ok: true, prueba: true });
    }

    console.error('[webhook mercadopago]', e);
    const detalle = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : 'error desconocido';
    // queda en la actividad del panel para verlo sin entrar a Netlify
    await sb
      ?.from('eventos')
      .insert({ tipo: 'webhook_error', fuente: 'mercadopago', descripcion: `Error del webhook (${tipo} ${dataId}): ${detalle}` })
      .then(
        () => undefined,
        () => undefined,
      );
    // 500 para que Mercado Pago reintente más tarde
    return NextResponse.json({ error: 'no se pudo procesar', detalle }, { status: 500 });
  }
}
