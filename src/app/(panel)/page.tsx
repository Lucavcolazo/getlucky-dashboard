import Link from 'next/link';
import { ChipApp } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { estadoConexiones, isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { hace, numero, plata, porcentaje } from '@/lib/format';
import { inicioDeMes, resumenVentas, variacion, ventasPorApp } from '@/lib/metrics';
import { supabaseServer } from '@/lib/supabase/server';
import { precioVenta } from '@/lib/types';
import styles from './inicio.module.css';

export const metadata = { title: 'Inicio' };

const ZONA = 'America/Argentina/Buenos_Aires';

function saludo(ahora = new Date()) {
  const hora = Number(new Intl.DateTimeFormat('es-AR', { hour: 'numeric', hourCycle: 'h23', timeZone: ZONA }).format(ahora));
  return hora < 6 ? 'Buenas noches' : hora < 13 ? 'Buen día' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';
}

/** Nombre para el saludo: el que tenga cargado el usuario en Supabase (user_metadata.nombre). */
async function nombreDelUsuario() {
  if (isDemo) return null;
  const {
    data: { user },
  } = await (await supabaseServer()).auth.getUser();
  const nombre = user?.user_metadata?.nombre;
  return typeof nombre === 'string' && nombre.trim() ? nombre.trim() : null;
}

/** "+12%" o "−4%" contra el mes anterior, con su tono. */
function Delta({ v }: { v: number | null }) {
  if (v === null) return null;
  if (Math.abs(v) < 0.0005) return <span className={styles.delta}>igual que el mes pasado</span>;
  return (
    <span className={styles.delta} data-tono={v > 0 ? 'bueno' : 'malo'}>
      {v > 0 ? '+' : '−'}
      {porcentaje(Math.abs(v))} vs mes pasado
    </span>
  );
}

export default async function Inicio() {
  const [d, nombre] = await Promise.all([getDatos(), nombreDelUsuario()]);
  const r = resumenVentas(d);
  const delMes = ventasPorApp(d, inicioDeMes());
  const totales = ventasPorApp(d);
  const con = estadoConexiones();
  const hoy = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).format(new Date());

  const hayMensuales = d.apps.some((a) => a.tipo === 'mensual');
  const suscripcionesActivas = d.licencias.filter((l) => l.estado === 'activa' && l.pago_id?.startsWith('suscripcion:')).length;

  // apps a la venta primero, después las que tuvieron ventas, después el resto
  const apps = [...d.apps].sort((a, b) => Number(b.activa) - Number(a.activa) || a.nombre.localeCompare(b.nombre, 'es'));

  const revisar = [
    r.pagosSinLicencia.length > 0 && {
      texto: `${r.pagosSinLicencia.length} ${r.pagosSinLicencia.length === 1 ? 'pago aprobado sin licencia' : 'pagos aprobados sin licencia'}`,
      href: '/pagos?revisar=sin-licencia',
    },
    r.pagosPendientes > 0 && { texto: `${r.pagosPendientes} ${r.pagosPendientes === 1 ? 'pago pendiente' : 'pagos pendientes'}`, href: '/pagos?estado=pendiente' },
    d.eventos.some((e) => e.tipo === 'webhook_error') && { texto: 'Errores del webhook de Mercado Pago', href: '/conexiones#mercadopago' },
    // solo los últimos 3 días: un error viejo ya resuelto no queda colgado acá
    d.eventos.some((e) => e.tipo === 'mail_error' && Date.now() - new Date(e.created_at).getTime() < 3 * 86400000) && {
      texto: 'Un mail de compra no salió',
      href: '/conexiones#mail',
    },
    ...d.apps
      .filter((a) => a.activa && (precioVenta(a) <= 0 || !a.url))
      .map((a) => ({ texto: `${a.nombre}: activa pero le falta ${precioVenta(a) <= 0 ? 'precio' : 'link'}`, href: `/apps/${a.id}` })),
  ].filter(Boolean) as { texto: string; href: string }[];

  const conexiones = [
    { nombre: 'Base de datos', ok: con.supabase && !d.aviso, href: '/conexiones#supabase' },
    { nombre: 'Mercado Pago', ok: con.mercadopago && con.mercadopagoSecret, href: '/conexiones#mercadopago' },
    { nombre: 'Mail de compra', ok: con.smtp, href: '/conexiones#mail' },
    { nombre: 'Meta Ads', ok: con.meta, href: '/conexiones#meta' },
  ];

  return (
    <div className="pagina">
      <div className="pagina__head">
        <div>
          <h1 className="titulo">
            {saludo()}
            {nombre ? `, ${nombre}` : ''}.
          </h1>
          <p className="bajada">
            {hoy.charAt(0).toUpperCase() + hoy.slice(1)}.{' '}
            {isDemo
              ? 'Estás viendo datos de ejemplo.'
              : r.ventasMes
                ? `Este mes van ${numero(r.ventasMes)} ${r.ventasMes === 1 ? 'venta' : 'ventas'} por ${plata(r.ingresosMes)}.`
                : 'Este mes todavía no entró ninguna venta.'}
          </p>
        </div>
        <div className={styles.acciones}>
          <Link href="/compradores/dar" className="btn btn--borde">
            Dar licencia
          </Link>
          <Link href="/apps/nueva" className="btn btn--negro">
            Nueva app
          </Link>
        </div>
      </div>

      {d.aviso && (
        <p className="aviso aviso--error" role="alert">
          {d.aviso}
        </p>
      )}

      <section className={`bloque ${styles.cifras}`} aria-label="Números de este mes">
        <div>
          <p className={styles.cifraLabel}>Ingresos del mes</p>
          <p className={styles.cifra}>{plata(r.ingresosMes)}</p>
          <Delta v={variacion(r.ingresosMes, r.ingresosMesAnterior)} />
        </div>
        <div>
          <p className={styles.cifraLabel}>Ventas del mes</p>
          <p className={styles.cifra}>{numero(r.ventasMes)}</p>
          <Delta v={variacion(r.ventasMes, r.ventasMesAnterior)} />
        </div>
        <div>
          <p className={styles.cifraLabel}>Licencias activas</p>
          <p className={styles.cifra}>{numero(r.licenciasActivas)}</p>
          <span className={styles.delta}>{r.licenciasManuales ? `${numero(r.licenciasManuales)} dadas a mano` : 'en todas las apps'}</span>
        </div>
        {hayMensuales ? (
          <div>
            <p className={styles.cifraLabel}>Suscripciones al día</p>
            <p className={styles.cifra}>{numero(suscripcionesActivas)}</p>
            <span className={styles.delta}>apps mensuales</span>
          </div>
        ) : (
          <div>
            <p className={styles.cifraLabel}>Ticket promedio</p>
            <p className={styles.cifra}>{r.ventasMes ? plata(r.ticketMes) : '—'}</p>
            <span className={styles.delta}>este mes</span>
          </div>
        )}
      </section>

      <div className={styles.grilla}>
        <section className="bloque" aria-labelledby="t-apps">
          <div className="bloque__head">
            <h2 id="t-apps" className="bloque__titulo">
              Apps
            </h2>
            <Link href="/apps" className="bloque__sub">
              Ver todas
            </Link>
          </div>
          {apps.length ? (
            <ul className={styles.apps}>
              {apps.map((app) => {
                const mes = delMes.find((x) => x.app.id === app.id);
                const total = totales.find((x) => x.app.id === app.id);
                const precio = precioVenta(app);
                return (
                  <li key={app.id}>
                    <Link href={`/apps/${app.id}`} className={styles.app}>
                      <span className={styles.swatch} style={{ background: colorDeApp(app.id, d.apps) }} aria-hidden="true" />
                      <span className={styles.appNombre}>
                        <strong>{app.nombre}</strong>
                        <span>
                          {precio > 0 ? `${plata(precio)}${app.tipo === 'mensual' ? ' por mes' : ''}` : 'sin precio'} ·{' '}
                          {app.tipo === 'mensual' ? 'suscripción' : 'pago único'}
                        </span>
                      </span>
                      <span className={styles.appDato}>
                        <strong>{numero(mes?.ventas ?? 0)}</strong>
                        <span>este mes</span>
                      </span>
                      <span className={styles.appDato}>
                        <strong>{numero(total?.licenciasActivas ?? 0)}</strong>
                        <span>licencias</span>
                      </span>
                      <span className={styles.appDato}>
                        <strong>{plata(total?.ingresos ?? 0)}</strong>
                        <span>en total</span>
                      </span>
                      <span className={styles.appEstado}>
                        <ChipApp app={app} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="vacio">
              <p className="vacio__titulo">Todavía no hay apps.</p>
              <p>Cargá la primera con su precio y su link, y el checkout ya la puede cobrar.</p>
              <Link href="/apps/nueva" className="btn btn--negro btn--chico">
                Crear la primera app
              </Link>
            </div>
          )}
        </section>

        <div className={styles.columna}>
          <section className="bloque" aria-labelledby="t-revisar">
            <div className="bloque__head">
              <h2 id="t-revisar" className="bloque__titulo">
                Para revisar
              </h2>
            </div>
            {revisar.length ? (
              <ul className={styles.revisar}>
                {revisar.map((x) => (
                  <li key={x.texto}>
                    <Link href={x.href}>{x.texto}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.tranqui}>Nada pendiente. Todo en orden.</p>
            )}
            <ul className={styles.conexiones} aria-label="Conexiones">
              {conexiones.map((c) => (
                <li key={c.nombre}>
                  <Link href={c.href}>
                    <span className={styles.punto} data-ok={c.ok} aria-hidden="true" />
                    {c.nombre}
                    <span className="sr-only">{c.ok ? ': conectado' : ': sin conectar'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="bloque" aria-labelledby="t-actividad">
            <div className="bloque__head">
              <h2 id="t-actividad" className="bloque__titulo">
                Actividad
              </h2>
            </div>
            {d.eventos.length ? (
              <ol className={styles.actividad}>
                {d.eventos.slice(0, 7).map((e) => (
                  <li key={e.id}>
                    <span className={styles.evento}>{e.descripcion}</span>
                    <time className={styles.cuando} dateTime={e.created_at}>
                      {hace(e.created_at)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.tranqui}>Todavía no hay movimiento. Las ventas, licencias y avisos aparecen acá.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
