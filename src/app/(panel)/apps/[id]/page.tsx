import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FormApp } from '@/components/Formularios';
import { GraficoColumnas } from '@/components/Graficos';
import { ChipApp, ChipSuscripcion, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { getDatos } from '@/lib/data';
import { fecha, mesCorto, numero, plata } from '@/lib/format';
import { porApp, ultimosMeses } from '@/lib/metrics';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  return { title: d.apps.find((a) => a.id === id)?.nombre ?? 'App' };
}

export default async function AppPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  const fila = porApp(d).find((f) => f.app.id === id);
  if (!fila) notFound();
  const { app } = fila;

  const subs = d.suscripciones
    .filter((s) => s.app_id === id)
    .sort((a, b) => b.inicio.localeCompare(a.inicio));
  const meses = ultimosMeses(12);
  const ingresos = meses.map((m) =>
    d.pagos.filter((p) => p.app_id === id && p.estado === 'aprobado' && p.pagado_at.slice(0, 7) === m).reduce((t, p) => t + p.monto, 0),
  );
  const cliente = (cid: string) => d.clientes.find((c) => c.id === cid);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps / detalle" titulo={`${app.nombre}.`} bajada={app.descripcion}>
        <ChipApp estado={app.estado} />
        <Link href="/apps" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>

      <section className="grilla grilla--kpis" aria-label="Números de la app">
        <Kpi label="Recurrente" valor={plata(fila.mrr)} destacado />
        <Kpi label="Clientes activos" valor={numero(fila.activos)} />
        <Kpi label="Cobrado últimos 30 días" valor={plata(fila.ingresos30)} />
        <Kpi label="Bajas últimos 90 días" valor={numero(fila.bajas90)} />
      </section>

      <section className="bloque" aria-labelledby="t-ing">
        <div className="bloque__head">
          <h2 id="t-ing" className="bloque__titulo">
            Cobrado por mes
          </h2>
          <p className="bloque__sub">últimos 12 meses</p>
        </div>
        <GraficoColumnas
          titulo={`Cobrado por mes de ${app.nombre}`}
          categorias={meses.map(mesCorto)}
          series={[{ nombre: app.nombre, color: colorDeApp(app.id, d.apps), valores: ingresos }]}
          formato="plata"
        />
      </section>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-subs">
          <div className="bloque__head">
            <h2 id="t-subs" className="bloque__titulo">
              Suscriptores
            </h2>
            <p className="bloque__sub">{subs.length} en total</p>
          </div>
          {subs.length ? (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th scope="col">Cliente</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Desde</th>
                    <th scope="col" className="num">Precio</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/clientes/${s.cliente_id}`}>{cliente(s.cliente_id)?.nombre ?? 'Cliente'}</Link>
                        <span className="tabla__sub">{cliente(s.cliente_id)?.negocio}</span>
                      </td>
                      <td>
                        <ChipSuscripcion estado={s.estado} />
                      </td>
                      <td>{fecha(s.inicio)}</td>
                      <td className="num">{plata(s.precio_mensual)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="bloque__sub">Nadie la usa todavía.</p>
          )}
        </section>

        <section className="bloque" aria-labelledby="t-editar">
          <div className="bloque__head">
            <h2 id="t-editar" className="bloque__titulo">
              Datos de la app
            </h2>
          </div>
          <FormApp app={app} />
        </section>
      </div>
    </div>
  );
}
