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

  const sb = supabaseAdmin();
  try {
    if (tipo === 'subscription_preapproval') await procesarSuscripcion(sb, dataId);
    else if (tipo === 'subscription_authorized_payment') await procesarCobroSuscripcion(sb, dataId);
    else if (tipo === 'payment') await procesarPago(sb, dataId);
    else return NextResponse.json({ ok: true, ignorado: tipo });
    return NextResponse.json({ ok: true });
  } catch (e) {
    // Firma válida pero el recurso no existe en Mercado Pago: es la notificación de
    // prueba del panel de Mercado Pago (trae un id inventado). Se registra y se responde OK.
    if (e instanceof ErrorMp && e.status === 404) {
      await sb.from('eventos').insert({
        tipo: 'notificacion_prueba',
        fuente: 'mercadopago',
        descripcion: `Notificación de prueba recibida (${tipo || 'sin tipo'} ${dataId}): la conexión funciona`,
      });
      return NextResponse.json({ ok: true, prueba: true });
    }
    console.error('[webhook mercadopago]', e);
    // 500 para que Mercado Pago reintente más tarde; el detalle ayuda a encontrar el problema
    const detalle = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : 'error desconocido';
    return NextResponse.json({ error: 'no se pudo procesar', detalle }, { status: 500 });
  }
}
