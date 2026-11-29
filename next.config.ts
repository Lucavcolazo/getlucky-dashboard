import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Volver a una página que ya viste en los últimos 30 s es instantáneo (sin pedirle nada
    // al servidor). Guardar algo (licencia, app) refresca igual: las acciones invalidan esto.
    staleTimes: { dynamic: 30, static: 300 },
  },
  // Panel privado: que ningún buscador lo indexe, incluidas las rutas que no son páginas.
  // (Además de la meta robots del layout.) No se bloquea en robots.txt a propósito:
  // si los buscadores no pueden entrar, tampoco ven el noindex.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
      },
    ];
  },
};

export default nextConfig;
