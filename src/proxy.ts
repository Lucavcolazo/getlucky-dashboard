import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Refresca la sesión de Supabase en cada pedido y manda al login a quien no entró.
// Sin Supabase configurado (modo demo) deja pasar todo.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        for (const c of lista) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of lista) response.cookies.set(c.name, c.value, c.options);
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const esLogin = request.nextUrl.pathname.startsWith('/login');
  if (!user && !esLogin) {
    const destino = request.nextUrl.clone();
    destino.pathname = '/login';
    return NextResponse.redirect(destino);
  }
  if (user && esLogin) {
    const destino = request.nextUrl.clone();
    destino.pathname = '/';
    return NextResponse.redirect(destino);
  }
  return response;
}

export const config = {
  // todo menos archivos estáticos y las rutas públicas: el webhook (Mercado Pago no tiene
  // sesión) y las que llaman las microapps (checkout y estado de compra)
  matcher: ['/((?!_next/static|_next/image|favicon.svg|cursor.svg|api/webhooks|api/checkout|api/estado-compra).*)'],
};
