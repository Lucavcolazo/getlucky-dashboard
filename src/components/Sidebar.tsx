'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Wordmark } from './Wordmark';
import styles from './Sidebar.module.css';

const items = [
  { href: '/', label: 'Inicio', icono: 'M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z' },
  { href: '/apps', label: 'Apps', icono: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7' },
  { href: '/compradores', label: 'Compradores', icono: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.3 3.3-5.5 6.5-5.5s5.9 2.2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.8 2.7 2.7 3 5.2' },
  // solo con SUSCRIPCIONES_ACTIVAS=true
  { href: '/clientes', label: 'Clientes', suscripciones: true, icono: 'M4 5h16v14H4zM8 9h8M8 13h5' },
  { href: '/pagos', label: 'Pagos', icono: 'M3 6.5h18v11H3zM3 10h18M7 14.5h4' },
  { href: '/estadisticas', label: 'Estadísticas', icono: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  { href: '/conexiones', label: 'Conexiones', icono: 'M9 15l6-6M10.5 6.5l1.8-1.8a4 4 0 0 1 5.7 5.7l-1.8 1.8M13.5 17.5l-1.8 1.8a4 4 0 0 1-5.7-5.7l1.8-1.8' },
];

export function Sidebar({
  demo,
  suscripciones,
  salir,
  usuario,
}: {
  demo: boolean;
  suscripciones: boolean;
  salir: () => Promise<void>;
  usuario?: string | null;
}) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);

  useEffect(() => setAbierto(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activo = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <>
      <header className={styles.barraMovil}>
        <Link href="/" aria-label="Ir al inicio" className={styles.logo}>
          <Wordmark size={20} />
        </Link>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={abierto}
          aria-controls="menu-panel"
          aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
          onClick={() => setAbierto((v) => !v)}
        >
          <span aria-hidden="true" data-abierto={abierto} />
        </button>
      </header>

      <aside id="menu-panel" className={styles.sidebar} data-abierto={abierto}>
        <Link href="/" aria-label="Ir al inicio" className={`${styles.logo} ${styles.logoDesk}`}>
          <Wordmark size={22} />
        </Link>

        <nav aria-label="Panel">
          <ul className={styles.lista}>
            {items.filter((it) => suscripciones || !it.suscripciones).map((it) => (
              <li key={it.href}>
                <Link href={it.href} className={styles.link} aria-current={activo(it.href) ? 'page' : undefined}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={it.icono} />
                  </svg>
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.pie}>
          {demo ? (
            <p className={styles.demo}>
              <strong>Modo demo.</strong> Datos de ejemplo. Conectá Supabase para usar los tuyos.
            </p>
          ) : (
            <form action={salir}>
              {usuario && <p className={styles.quien}>{usuario}</p>}
              <button type="submit" className={styles.link}>
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 4h4.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l4-4-4-4M14 12H4" />
                </svg>
                Cerrar sesión
              </button>
            </form>
          )}
        </div>
      </aside>
    </>
  );
}
