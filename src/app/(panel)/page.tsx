import Link from 'next/link';
import { GraficoLinea } from '@/components/Graficos';
import { BarrasHorizontales, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { estadoConexiones, isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { hace, mesCorto, numero, plata, porcentaje } from '@/lib/format';
import { porApp, resumen, serieMensual, variacion } from '@/lib/metrics';
import styles from './resumen.module.css';

export const metadata = { title: 'Resumen' };

export default async function ResumenPage() {
  const d = await getDatos();
  const r = resumen(d);
  const serie = serieMensual(d, 12);
  const apps = porApp(d).filter((a) => a.app.estado !== 'borrador');
  const con = estadoConexiones();
  const conexiones = [
    { nombre: 'Base de datos', ok: con.supabase, href: '/conexiones#supabase' },
    { nombre: 'Mercado Pago', ok: con.mercadopago, href: '/conexiones#mercadopago' },
    { nombre: 'Meta Ads', ok: con.meta, href: '/conexiones#meta' },
  ];
  const revisar = [
    r.pagosRechazadosMes > 0 && { texto: `${r.pagosRechazadosMes} pagos rechazados este mes`, href: '/pagos?estado=rechazado' },
    r.pagosPendientes > 0 && { texto: `${r.pagosPendientes} pagos pendientes`, href: '/pagos?estado=pendiente' },
    d.suscripciones.some((s) => s.estado === 'pausada') && {
      texto: `${d.suscripciones.filter((s) => s.estado === 'pausada').length} suscripciones pausadas`,
      href: '/clientes?estado=pausada',
    },
  ].filter(Boolean) as { texto: string; href: string }[];

  // Guía mientras el panel está vacío: desaparece cuando entra el primer pago.
  const appConPlan = d.apps.find((a) => a.mp_plan_id);
  const pasos = [
    { titulo: 'Creá tu primera app', texto: 'Nombre, precio y una línea de qué resuelve.', hecho: d.apps.length > 0, href: '/apps/nueva' },
    {
      titulo: 'Creá su plan de cobro',
      texto: 'Desde la app, un botón crea el plan en Mercado Pago y te da el link.',
      hecho: Boolean(appConPlan),
      href: d.apps[0] ? `/apps/${d.apps[0].id}` : '/apps',
    },
    { titulo: 'Mandá el link por MD', texto: 'Cuando alguien se suscribe, aparece solo en Clientes.', hecho: d.clientes.length > 0, href: '/clientes' },
    { titulo: 'Recibí el primer pago', texto: 'Cada cobro mensual entra solo a Pagos.', hecho: d.pagos.some((p) => p.estado === 'aprobado'), href: '/pagos' },
  ];
  const mostrarPasos = !isDemo && !pasos.every((p) => p.hecho);

  return (
    <div className="pagina">
      <Encabezado
        etiqueta="// resumen"
        titulo="Centro de mando."
        bajada={isDemo ? 'Estás viendo datos de ejemplo. Conectá Supabase en Conexiones para ver los tuyos.' : undefined}
      >
        <Link href="/clientes/nuevo" className="btn btn--borde">
          Nuevo cliente
        </Link>
        <Link href="/apps/nueva" className="btn btn--negro">
          Nueva app
        </Link>
      </Encabezado>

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
        <Kpi label="Recurrente por mes" valor={plata(r.mrr)} variacion={variacion(r.mrr, r.mrrAnterior)} destacado />
        <Kpi label="Clientes activos" valor={numero(r.clientesActivos)} variacion={variacion(r.clientesActivos, r.clientesActivosAnterior)} />
        <Kpi label="Cobrado este mes" valor={plata(r.ingresosMes)} variacion={variacion(r.ingresosMes, r.ingresosMesAnterior)} />
        <Kpi label="Altas del mes" valor={numero(r.altasMes)} variacion={variacion(r.altasMes, r.altasMesAnterior)} />
        <Kpi
          label="Bajas del mes"
          valor={numero(r.bajasMes)}
          detalle={r.clientesActivos ? `${porcentaje(r.churn)} de cancelación · ${plata(r.arpu)} por cliente` : undefined}
        />
      </section>

      <div className="grilla grilla--principal">
        <section className="bloque" aria-labelledby="t-mrr">
          <div className="bloque__head">
            <h2 id="t-mrr" className="bloque__titulo">
              Ingreso mensual recurrente
            </h2>
            <p className="bloque__sub">últimos 12 meses</p>
          </div>
          <GraficoLinea
            titulo="Ingreso mensual recurrente"
            puntos={serie.map((p) => ({ label: mesCorto(p.mes), valor: p.mrr }))}
            vacio="Cuando tengas la primera suscripción activa, acá vas a ver cómo crece el ingreso mes a mes."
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
              Ingreso recurrente por app
            </h2>
            <Link href="/apps" className="bloque__sub">
              ver apps
            </Link>
          </div>
          {apps.length ? (
            <BarrasHorizontales
              formato={plata}
              filas={apps
                .sort((a, b) => b.mrr - a.mrr)
                .map((a) => ({
                  label: a.app.nombre,
                  valor: a.mrr,
                  detalle: `${a.activos} activos`,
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
