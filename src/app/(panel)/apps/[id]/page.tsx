import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Copiar } from '@/components/Copiar';
import { FormApp, FormPlanMp } from '@/components/Formularios';
import { estadoConexiones, isDemo } from '@/lib/config';
import { linkSuscripcion } from '@/lib/mercadopago';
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

      <section className="bloque" aria-labelledby="t-mp">
        <div className="bloque__head">
          <h2 id="t-mp" className="bloque__titulo">
            Cobro con Mercado Pago
          </h2>
          <span className={`chip ${app.mp_plan_id ? 'chip--ok' : 'chip--alerta'}`}>{app.mp_plan_id ? 'plan activo' : 'sin plan'}</span>
        </div>
        {app.mp_plan_id ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <p className="bajada" style={{ marginTop: 0 }}>
              Mandá este link por MD: el cliente se suscribe y cada cobro mensual entra solo al panel.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
              <code style={{ padding: '0.35rem 0.6rem', borderRadius: 8, background: 'var(--neutro-fondo)', fontSize: '0.85rem', overflowWrap: 'anywhere' }}>
                {linkSuscripcion(app.mp_plan_id)}
              </code>
              <Copiar texto={linkSuscripcion(app.mp_plan_id)} />
              <a className="btn btn--borde btn--chico" href={linkSuscripcion(app.mp_plan_id)} target="_blank" rel="noopener">
                Abrir
              </a>
            </div>
            <p className="campo__ayuda">
              Plan {app.mp_plan_id} · {plata(app.precio_mensual)} por mes. Si cambiás el precio, editalo también en Mercado Pago (o borrá el id y
              creá un plan nuevo).
            </p>
          </div>
        ) : isDemo ? (
          <p className="bloque__sub">En modo demo no se crean planes.</p>
        ) : estadoConexiones().mercadopago ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <p className="bajada" style={{ marginTop: 0 }}>
              Crea un plan de suscripción mensual de {plata(app.precio_mensual)} con el nombre de la app, y te da el link para compartir.
            </p>
            <FormPlanMp appId={app.id} />
          </div>
        ) : (
          <p className="bloque__sub">
            Cargá <code>MERCADOPAGO_ACCESS_TOKEN</code> en las variables de entorno para crear el plan desde acá.
          </p>
        )}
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
