import { GraficoColumnas, GraficoLinea } from '@/components/Graficos';
import { BarrasHorizontales, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp, SERIES } from '@/lib/colores';
import { isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { metaDemo } from '@/lib/demo';
import { mesCorto, numero, plata, porcentaje } from '@/lib/format';
import { metricasMeta } from '@/lib/meta';
import { porApp, porOrigen, serieMensual, ultimosMeses } from '@/lib/metrics';
import { ORIGENES } from '@/lib/types';

export const metadata = { title: 'Estadísticas' };

export default async function EstadisticasPage() {
  const d = await getDatos();
  const serie = serieMensual(d, 12);
  const meses = ultimosMeses(12);
  const etiquetas = meses.map(mesCorto);
  const apps = porApp(d).filter((a) => a.app.estado !== 'borrador');
  const origenes = porOrigen(d);

  const meta = isDemo ? { datos: metaDemo } : await metricasMeta();
  const hace30 = Date.now() - 30 * 86400000;
  const nuevosMeta = d.clientes.filter((c) => c.origen === 'meta_ads' && new Date(c.created_at).getTime() >= hace30).length;
  const costoPorCliente = meta.datos && nuevosMeta ? meta.datos.gasto / nuevosMeta : null;

  const totalAlta = serie.reduce((t, p) => t + p.altas, 0);
  const totalBaja = serie.reduce((t, p) => t + p.bajas, 0);

  // cobrado por app y por mes (columnas agrupadas, una serie por app)
  const seriesApps = apps
    .slice(0, SERIES.length)
    .map(({ app }) => ({
      nombre: app.nombre,
      color: colorDeApp(app.id, d.apps),
      valores: meses.map((m) =>
        d.pagos.filter((p) => p.app_id === app.id && p.estado === 'aprobado' && p.pagado_at.slice(0, 7) === m).reduce((t, p) => t + p.monto, 0),
      ),
    }))
    // solo las apps que cobraron algo en el período
    .filter((s) => s.valores.some((v) => v > 0));

  return (
    <div className="pagina">
      <Encabezado etiqueta="// estadísticas" titulo="Cómo viene." bajada="La foto de los últimos 12 meses." />

      <section className="grilla grilla--kpis" aria-label="Totales del año">
        <Kpi label="Cobrado en 12 meses" valor={plata(serie.reduce((t, p) => t + p.ingresos, 0))} destacado />
        <Kpi label="Altas en 12 meses" valor={numero(totalAlta)} />
        <Kpi label="Bajas en 12 meses" valor={numero(totalBaja)} detalle={totalAlta ? `${porcentaje(totalBaja / totalAlta)} de las altas` : undefined} />
        <Kpi
          label="Costo por cliente (Meta)"
          valor={costoPorCliente ? plata(costoPorCliente) : '—'}
          detalle={meta.datos ? `${nuevosMeta} clientes nuevos · ${meta.datos.periodo}` : 'Conectá Meta Ads para calcularlo'}
        />
      </section>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-mrr">
          <div className="bloque__head">
            <h2 id="t-mrr" className="bloque__titulo">
              Ingreso mensual recurrente
            </h2>
            <p className="bloque__sub">al cierre de cada mes</p>
          </div>
          <GraficoLinea titulo="Ingreso mensual recurrente" puntos={serie.map((p, i) => ({ label: etiquetas[i], valor: p.mrr }))} />
        </section>

        <section className="bloque" aria-labelledby="t-activos">
          <div className="bloque__head">
            <h2 id="t-activos" className="bloque__titulo">
              Clientes activos
            </h2>
            <p className="bloque__sub">al cierre de cada mes</p>
          </div>
          <GraficoLinea
            titulo="Clientes activos"
            formato="numero"
            color="var(--serie-2)"
            puntos={serie.map((p, i) => ({ label: etiquetas[i], valor: p.activos }))}
          />
        </section>
      </div>

      <section className="bloque" aria-labelledby="t-altas">
        <div className="bloque__head">
          <h2 id="t-altas" className="bloque__titulo">
            Altas y bajas por mes
          </h2>
          <p className="bloque__sub">suscripciones</p>
        </div>
        <GraficoColumnas
          titulo="Altas y bajas por mes"
          categorias={etiquetas}
          series={[
            { nombre: 'Altas', color: SERIES[3], valores: serie.map((p) => p.altas) },
            { nombre: 'Bajas', color: SERIES[0], valores: serie.map((p) => p.bajas) },
          ]}
        />
      </section>

      {seriesApps.length > 0 && (
        <section className="bloque" aria-labelledby="t-apps">
          <div className="bloque__head">
            <h2 id="t-apps" className="bloque__titulo">
              Cobrado por app
            </h2>
            <p className="bloque__sub">por mes</p>
          </div>
          <GraficoColumnas titulo="Cobrado por app y por mes" categorias={etiquetas} series={seriesApps} formato="plata" />
        </section>
      )}

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-origen">
          <div className="bloque__head">
            <h2 id="t-origen" className="bloque__titulo">
              De dónde vienen los clientes
            </h2>
            <p className="bloque__sub">todos los clientes</p>
          </div>
          <BarrasHorizontales
            formato={numero}
            filas={origenes.map((o) => ({
              label: ORIGENES[o.origen],
              valor: o.clientes,
              detalle: `${o.activos} activos · ${plata(o.mrr)}/mes`,
              color: 'var(--serie-2)',
            }))}
          />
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
              <Kpi label="Mensajes" valor={numero(meta.datos.mensajes)} />
              <Kpi label="Clientes nuevos" valor={numero(nuevosMeta)} />
            </div>
          ) : (
            <p className="bloque__sub">{meta.error ?? 'Cuando conectes Meta Ads vas a ver acá cuánto invertís y cuántos clientes te trae.'}</p>
          )}
        </section>
      </div>
    </div>
  );
}
