import type { NextRequest } from 'next/server';
import { normalizarMail } from '@/lib/licencias';
import { MAIL_VALIDO, SLUG_VALIDO, adminOpcional, dentroDelLimite, origenRechazado, origenesPermitidos, preflight, responder, sinConfigurar } from '@/lib/publico';

// POST /api/estado-compra  { email, app }  ->  { lista: true | false }
// Lo consulta la microapp al volver de Mercado Pago, para saber si la licencia ya está.
// Responde solo true o false (nunca si el mail existe o qué otras apps tiene), y con
// límite por IP para que no sirva para averiguar mails.

export async function OPTIONS(req: NextRequest) {
  const sb = adminOpcional();
  if (!sb) return sinConfigurar();
  return preflight(req, await origenesPermitidos(sb));
}

export async function POST(req: NextRequest) {
  const sb = adminOpcional();
  if (!sb) return sinConfigurar();
  const permitidos = await origenesPermitidos(sb);
  if (origenRechazado(req, permitidos)) return responder(req, permitidos, { error: 'origen no permitido' }, 403);

  // Alcanza para que la app pregunte cada 3 segundos durante un par de minutos.
  if (!(await dentroDelLimite(sb, req, 'estado-compra', [[30, 60], [200, 86400]], 'frenar'))) {
    return responder(req, permitidos, { error: 'Demasiadas consultas. Probá de nuevo en un rato.' }, 429);
  }

  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? normalizarMail(body.email) : '';
  const slug = typeof body.app === 'string' ? body.app.trim().toLowerCase() : '';
  if (!MAIL_VALIDO.test(email) || !SLUG_VALIDO.test(slug)) return responder(req, permitidos, { lista: false });

  const { data: userId, error: e1 } = await sb.schema('core').rpc('usuario_por_email', { p_email: email });
  if (e1) {
    console.error('[estado-compra]', e1.message);
    return responder(req, permitidos, { lista: false });
  }
  if (!userId) return responder(req, permitidos, { lista: false });

  const { data, error } = await sb
    .schema('core')
    .from('licencias')
    .select('id')
    .eq('user_id', userId)
    .eq('app', slug)
    .eq('estado', 'activa')
    .maybeSingle();
  if (error) console.error('[estado-compra]', error.message);
  return responder(req, permitidos, { lista: Boolean(data) });
}
