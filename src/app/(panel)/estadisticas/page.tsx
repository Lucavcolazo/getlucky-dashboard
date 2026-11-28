import { GraficoColumnas, GraficoLinea } from '@/components/Graficos';
import { BarrasHorizontales, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp, SERIES } from '@/lib/colores';
import { isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { metaDemo } from '@/lib/demo';
import { mesCorto, numero, plata } from '@/lib/format';
import { metricasMeta } from '@/lib/meta';
import { ventas, ventasPorApp, ventasPorMes } from '@/lib/metrics';

export const metadata = { title: 'Estadísticas' };

export default async function EstadisticasPage() {
  const d = await getDatos();
  const serie = ventasPorMes(d, 12);
  const etiquetas = serie.map((p) => mesCorto(p.mes));
  const apps = ventasPorApp(d).filter((a) => a.app.activa || a.ventas > 0);

  const totalIngresos = serie.reduce((t, p) => t + p.ingresos, 0);
  const totalVentas = serie.reduce((t, p) => t + p.ventas, 0);

  const meta = isDemo ? { datos: metaDemo } : await metricasMeta();
  const hace30 = Date.now() - 30 * 86400000;
  const ventas30 = ventas(d.pagos).filter((p) => new Date(p.pagado_at).getTime() >= hace30);
  const ingresos30 = ventas30.reduce((t, p) => t + p.monto, 0);
  const costoPorVenta = meta.datos && ventas30.length ? meta.datos.gasto / ventas30.length : null;

  // ingresos por app y por mes (columnas agrupadas, una serie por app)
  const seriesApps = apps
    .slice(0, SERIES.length)
    .map(({ app }) => ({
      nombre: app.nombre,
      color: colorDeApp(app.id, d.apps),
      valores: ventasPorMes(d, 12, app.id).map((p) => p.ingresos),
    }))
    // solo las apps que vendieron algo en el período
    .filter((s) => s.valores.some((v) => v > 0));

  return (
    <div className="pagina">
      <Encabezado etiqueta="// estadísticas" titulo="Cómo viene." bajada="La foto de los últimos 12 meses." />

      <section className="grilla grilla--kpis" aria-label="Totales del año">
        <Kpi label="Ingresos en 12 meses" valor={plata(totalIngresos)} destacado />
        <Kpi label="Ventas en 12 meses" valor={numero(totalVentas)} />
        <Kpi label="Ticket promedio" valor={totalVentas ? plata(totalIngresos / totalVentas) : '—'} />
        <Kpi
          label="Costo por venta (Meta)"
          valor={costoPorVenta ? plata(costoPorVenta) : '—'}
          detalle={meta.datos ? `${ventas30.length} ventas · ${meta.datos.periodo}` : 'Conectá Meta Ads para calcularlo'}
        />
      </section>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-ingresos">
          <div className="bloque__head">
            <h2 id="t-ingresos" className="bloque__titulo">
              Ingresos por mes
            </h2>
            <p className="bloque__sub">ventas de pago único</p>
          </div>
          <GraficoLinea
            titulo="Ingresos por mes"
            puntos={serie.map((p, i) => ({ label: etiquetas[i], valor: p.ingresos }))}
            vacio="Cuando entre la primera venta, acá vas a ver cuánto ingresa cada mes."
          />
        </section>

        <section className="bloque" aria-labelledby="t-ventas">
          <div className="bloque__head">
            <h2 id="t-ventas" className="bloque__titulo">
              Ventas por mes
            </h2>
            <p className="bloque__sub">pagos aprobados</p>
          </div>
          <GraficoColumnas
            titulo="Ventas por mes"
            categorias={etiquetas}
            series={[{ nombre: 'Ventas', color: SERIES[1], valores: serie.map((p) => p.ventas) }]}
            vacio="Todavía no hay ventas."
          />
        </section>
      </div>

      {seriesApps.length > 0 && (
        <section className="bloque" aria-labelledby="t-apps">
          <div className="bloque__head">
            <h2 id="t-apps" className="bloque__titulo">
              Ingresos por app
            </h2>
            <p className="bloque__sub">por mes</p>
          </div>
          <GraficoColumnas titulo="Ingresos por app y por mes" categorias={etiquetas} series={seriesApps} formato="plata" />
        </section>
      )}

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-porapp">
          <div className="bloque__head">
            <h2 id="t-porapp" className="bloque__titulo">
              Ventas por app
            </h2>
            <p className="bloque__sub">desde el principio</p>
          </div>
          {apps.length ? (
            <BarrasHorizontales
              formato={numero}
              filas={[...apps]
                .sort((a, b) => b.ventas - a.ventas)
                .map((a) => ({
                  label: a.app.nombre,
                  valor: a.ventas,
                  detalle: `${plata(a.ingresos)} · ${a.licenciasActivas} licencias activas`,
                  color: colorDeApp(a.app.id, d.apps),
                }))}
            />
          ) : (
            <p className="bloque__sub">Cargá tu primera app para ver sus números.</p>
          )}
        </section>

        <section className="bloque" aria-labelledby="t-meta">
          <div className="bloque__head">
            <h2 id="t-meta" className="bloque__titulo">
              Meta Ads
            </h2>
            <p className="bloque__sub">{meta.datos ? meta.datos.periodo : 'sin conectar'}</p>
          </div>
          {meta.datos ? (
            <div className="grilla grilla--kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
              <Kpi label="Invertido" valor={plata(meta.datos.gasto)} />
              <Kpi label="Clics" valor={numero(meta.datos.clics)} detalle={`${numero(meta.datos.impresiones)} vistas`} />
              <Kpi label="Ventas (todas)" valor={numero(ventas30.length)} detalle={plata(ingresos30)} />
              <Kpi label="Mensajes" valor={numero(meta.datos.mensajes)} />
            </div>
          ) : (
            <p className="bloque__sub">{meta.error ?? 'Cuando conectes Meta Ads vas a ver cuánto invertís y cuánto vuelve en ventas.'}</p>
          )}
        </section>
      </div>
    </div>
  );
}
