import { NextResponse, type NextRequest } from 'next/server';
import { firmaValida, procesarCobroSuscripcion, procesarPago, procesarSuscripcion } from '@/lib/mercadopago';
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

  try {
    const sb = supabaseAdmin();
    if (tipo === 'subscription_preapproval') await procesarSuscripcion(sb, dataId);
    else if (tipo === 'subscription_authorized_payment') await procesarCobroSuscripcion(sb, dataId);
    else if (tipo === 'payment') await procesarPago(sb, dataId);
    else return NextResponse.json({ ok: true, ignorado: tipo });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[webhook mercadopago]', e);
    // 500 para que Mercado Pago reintente más tarde
    return NextResponse.json({ error: 'no se pudo procesar' }, { status: 500 });
  }
}
