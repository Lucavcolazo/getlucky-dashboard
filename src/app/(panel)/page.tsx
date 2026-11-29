import Link from 'next/link';
import { GraficoLinea } from '@/components/Graficos';
import { BarrasHorizontales, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { estadoConexiones, isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { hace, mesCorto, numero, plata } from '@/lib/format';
import { precioVenta } from '@/lib/types';
import { inicioDeMes, resumenVentas, ventasPorApp, ventasPorMes, variacion } from '@/lib/metrics';
import styles from './resumen.module.css';

export const metadata = { title: 'Resumen' };

export default async function ResumenPage() {
  const d = await getDatos();
  const r = resumenVentas(d);
  const serie = ventasPorMes(d, 12);
  const apps = ventasPorApp(d, inicioDeMes()).filter((a) => a.app.activa || a.ventas > 0);
  const totalApps = ventasPorApp(d);
  const con = estadoConexiones();
  const conexiones = [
    { nombre: 'Base de datos', ok: con.supabase && !d.aviso, href: '/conexiones#supabase' },
    { nombre: 'Mercado Pago', ok: con.mercadopago, href: '/conexiones#mercadopago' },
    { nombre: 'Meta Ads', ok: con.meta, href: '/conexiones#meta' },
  ];
  const revisar = [
    r.pagosSinLicencia.length > 0 && {
      texto: `${r.pagosSinLicencia.length} ${r.pagosSinLicencia.length === 1 ? 'pago aprobado sin licencia' : 'pagos aprobados sin licencia'}`,
      href: '/pagos?revisar=sin-licencia',
    },
    r.pagosPendientes > 0 && { texto: `${r.pagosPendientes} pagos pendientes`, href: '/pagos?estado=pendiente' },
    d.eventos.some((e) => e.tipo === 'webhook_error') && {
      texto: 'Errores del webhook de Mercado Pago',
      href: '/conexiones#mercadopago',
    },
  ].filter(Boolean) as { texto: string; href: string }[];

  // Guía mientras el panel está vacío: desaparece cuando entra el primer pago.
  const appLista = d.apps.find((a) => a.activa && precioVenta(a) > 0 && a.url);
  const pasos = [
    { titulo: 'Creá tu primera app', texto: 'Nombre, identificador y una línea de qué resuelve.', hecho: d.apps.length > 0, href: '/apps/nueva' },
    {
      titulo: 'Dejala lista para vender',
      texto: 'Precio, link de la app y activa. Ahí el checkout ya la cobra.',
      hecho: Boolean(appLista),
      href: appLista ? `/apps/${appLista.id}` : d.apps[0] ? `/apps/${d.apps[0].id}` : '/apps',
    },
    {
      titulo: 'Conectá el mail de compra',
      texto: 'SMTP_USER y SMTP_PASS en Netlify: el "Ya es tuya" sale solo.',
      hecho: con.smtp,
      href: '/conexiones#mail',
    },
    { titulo: 'Recibí la primera venta', texto: 'La licencia y el mail salen solos. La ves en Compradores.', hecho: d.pagos.some((p) => p.estado === 'aprobado'), href: '/compradores' },
  ];
  const mostrarPasos = !isDemo && !pasos.every((p) => p.hecho);

  return (
    <div className="pagina">
      <Encabezado
        etiqueta="// resumen"
        titulo="Centro de mando."
        bajada={isDemo ? 'Estás viendo datos de ejemplo. Conectá Supabase en Conexiones para ver los tuyos.' : undefined}
      >
        <Link href="/compradores/dar" className="btn btn--borde">
          Dar licencia
        </Link>
        <Link href="/apps/nueva" className="btn btn--negro">
          Nueva app
        </Link>
      </Encabezado>

      {d.aviso && (
        <p className="aviso aviso--error" role="alert">
          {d.aviso}
        </p>
      )}

      {mostrarPasos && (
        <section className="bloque" aria-labelledby="t-pasos">
          <div className="bloque__head">
            <h2 id="t-pasos" className="bloque__titulo">
              Primeros pasos
            </h2>
            <p className="bloque__sub">
              {pasos.filter((p) => p.hecho).length} de {pasos.length}
            </p>
          </div>
          <ol className={styles.pasos}>
            {pasos.map((p, i) => (
              <li key={p.titulo} data-hecho={p.hecho}>
                <Link href={p.href} className={styles.paso}>
                  <span className={styles.pasoNum} aria-hidden="true">
                    {p.hecho ? '✓' : String(i + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.pasoTitulo}>
                    {p.titulo}
                    <span className="sr-only">{p.hecho ? ' (hecho)' : ' (pendiente)'}</span>
                  </span>
                  <span className={styles.pasoTexto}>{p.texto}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-label="Números del mes" className="grilla grilla--kpis">
        <Kpi label="Ingresos del mes" valor={plata(r.ingresosMes)} variacion={variacion(r.ingresosMes, r.ingresosMesAnterior)} destacado />
        <Kpi label="Ventas del mes" valor={numero(r.ventasMes)} variacion={variacion(r.ventasMes, r.ventasMesAnterior)} />
        <Kpi
          label="Ticket promedio"
          valor={r.ventasMes ? plata(r.ticketMes) : '—'}
          variacion={r.ventasMes ? variacion(r.ticketMes, r.ticketMesAnterior) : undefined}
        />
        <Kpi
          label="Licencias activas"
          valor={numero(r.licenciasActivas)}
          detalle={r.licenciasManuales ? `${r.licenciasManuales} dadas a mano` : 'en total'}
        />
      </section>

      <div className="grilla grilla--principal">
        <section className="bloque" aria-labelledby="t-ingresos">
          <div className="bloque__head">
            <h2 id="t-ingresos" className="bloque__titulo">
              Ingresos por mes
            </h2>
            <p className="bloque__sub">últimos 12 meses</p>
          </div>
          <GraficoLinea
            titulo="Ingresos por mes"
            puntos={serie.map((p) => ({ label: mesCorto(p.mes), valor: p.ingresos }))}
            vacio="Cuando entre la primera venta, acá vas a ver cuánto ingresa cada mes."
          />
        </section>

        <section className="bloque" aria-labelledby="t-actividad">
          <div className="bloque__head">
            <h2 id="t-actividad" className="bloque__titulo">
              Actividad
            </h2>
            <p className="bloque__sub">lo último</p>
          </div>
          {d.eventos.length ? (
            <ol className={styles.actividad}>
              {d.eventos.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <span className={styles.punto} data-tipo={e.tipo.split('_')[0]} aria-hidden="true" />
                  <span className={styles.evento}>{e.descripcion}</span>
                  <time className={styles.cuando} dateTime={e.created_at}>
                    {hace(e.created_at)}
                  </time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="bloque__sub">Todavía no hay movimiento.</p>
          )}
        </section>
      </div>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-apps">
          <div className="bloque__head">
            <h2 id="t-apps" className="bloque__titulo">
              Ventas por app
            </h2>
            <Link href="/apps" className="bloque__sub">
              este mes · ver apps
            </Link>
          </div>
          {apps.length ? (
            <BarrasHorizontales
              formato={numero}
              filas={apps
                .sort((a, b) => b.ventas - a.ventas || b.ingresos - a.ingresos)
                .map((a) => ({
                  label: a.app.nombre,
                  valor: a.ventas,
                  detalle: `${plata(a.ingresos)} · ${numero(totalApps.find((t) => t.app.id === a.app.id)?.ventas ?? 0)} en total`,
                  color: colorDeApp(a.app.id, d.apps),
                }))}
            />
          ) : (
            <p className="bloque__sub">Cargá tu primera app para ver sus números.</p>
          )}
        </section>

        <section className="bloque" aria-labelledby="t-estado">
          <div className="bloque__head">
            <h2 id="t-estado" className="bloque__titulo">
              Estado
            </h2>
          </div>
          <ul className={styles.conexiones}>
            {conexiones.map((c) => (
              <li key={c.nombre}>
                <Link href={c.href}>{c.nombre}</Link>
                <span className={`chip ${c.ok ? 'chip--ok' : 'chip--alerta'}`}>{c.ok ? 'conectado' : 'sin conectar'}</span>
              </li>
            ))}
          </ul>
          <h3 className={styles.subtitulo}>Para revisar</h3>
          {revisar.length ? (
            <ul className={styles.revisar}>
              {revisar.map((x) => (
                <li key={x.href}>
                  <Link href={x.href}>{x.texto}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bloque__sub">Nada pendiente. Todo en orden.</p>
          )}
        </section>
      </div>
    </div>
  );
}
