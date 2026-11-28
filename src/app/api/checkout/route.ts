import type { NextRequest } from 'next/server';
import { crearCheckout } from '@/lib/mercadopago';
import { MAIL_VALIDO, SLUG_VALIDO, adminOpcional, dentroDelLimite, origenRechazado, origenesPermitidos, preflight, responder, sinConfigurar } from '@/lib/publico';
import { normalizarMail } from '@/lib/licencias';

// POST /api/checkout  { email, app }  ->  { url }
// Lo llama la microapp cuando alguien toca "Comprar". Crea el checkout de Mercado Pago
// para ese mail y esa app, con el precio de core.apps. CORS: solo las apps registradas.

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

  if (!(await dentroDelLimite(sb, req, 'checkout', [[10, 60], [60, 86400]], 'pasar'))) {
    return responder(req, permitidos, { error: 'Demasiados intentos. Probá de nuevo en un rato.' }, 429);
  }

  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? normalizarMail(body.email) : '';
  const slug = typeof body.app === 'string' ? body.app.trim().toLowerCase() : '';
  if (!MAIL_VALIDO.test(email) || email.length > 200) return responder(req, permitidos, { error: 'Poné un mail válido.' }, 400);
  if (!SLUG_VALIDO.test(slug)) return responder(req, permitidos, { error: 'App inválida.' }, 400);

  const { data: app, error } = await sb
    .schema('core')
    .from('apps')
    .select('slug, nombre, precio, moneda, url, activa')
    .eq('slug', slug)
    .maybeSingle();
  if (error) {
    console.error('[checkout]', error.message);
    return responder(req, permitidos, { error: 'No se pudo iniciar la compra.' }, 500);
  }
  if (!app || !app.activa) return responder(req, permitidos, { error: 'Esta app no está a la venta.' }, 404);
  if (!app.url || Number(app.precio) <= 0) {
    console.error(`[checkout] ${slug} está activa pero le falta ${app.url ? 'precio' : 'url'}`);
    return responder(req, permitidos, { error: 'Esta app no está a la venta.' }, 404);
  }

  try {
    const pref = await crearCheckout({
      slug: app.slug,
      nombre: app.nombre,
      precio: Number(app.precio),
      moneda: app.moneda ?? 'ARS',
      url: app.url,
      email,
    });
    return responder(req, permitidos, { url: pref.init_point });
  } catch (e) {
    console.error('[checkout] Mercado Pago:', e);
    return responder(req, permitidos, { error: 'No se pudo iniciar la compra. Probá de nuevo.' }, 502);
  }
}
