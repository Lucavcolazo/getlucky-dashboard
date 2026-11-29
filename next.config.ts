import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
