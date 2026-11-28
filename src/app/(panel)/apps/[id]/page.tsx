import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Copiar } from '@/components/Copiar';
import { FormApp, FormLinkPago, FormPlanMp } from '@/components/Formularios';
import { GraficoColumnas } from '@/components/Graficos';
import { ChipApp, ChipLicencia, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { estadoConexiones, isDemo, suscripcionesActivas } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { fecha, mesCorto, numero, plata } from '@/lib/format';
import { linkSuscripcion } from '@/lib/mercadopago';
import { ventasPorApp, ventasPorMes } from '@/lib/metrics';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  return { title: d.apps.find((a) => a.id === id)?.nombre ?? 'App' };
}

function LinkCompartir({ url }: { url: string }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
      <code style={{ padding: '0.35rem 0.6rem', borderRadius: 8, background: 'var(--neutro-fondo)', fontSize: '0.85rem', overflowWrap: 'anywhere' }}>
        {url}
      </code>
      <Copiar texto={url} />
      <a className="btn btn--borde btn--chico" href={url} target="_blank" rel="noopener">
        Abrir
      </a>
    </div>
  );
}

export default async function AppPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  const fila = ventasPorApp(d).find((f) => f.app.id === id);
  if (!fila) notFound();
  const { app } = fila;

  const serie = ventasPorMes(d, 12, id);
  const licencias = d.licencias.filter((l) => l.app === app.slug);
  const mp = estadoConexiones().mercadopago;

  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps / detalle" titulo={`${app.nombre}.`} bajada={app.descripcion}>
        <ChipApp estado={app.estado} />
        <Link href="/apps" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>

      <section className="grilla grilla--kpis" aria-label="Números de la app">
        <Kpi label="Ingresos" valor={plata(fila.ingresos)} detalle="desde el principio" destacado />
        <Kpi label="Ventas" valor={numero(fila.ventas)} />
        <Kpi label="Ventas últimos 30 días" valor={numero(fila.ventas30)} />
        <Kpi label="Licencias activas" valor={numero(fila.licenciasActivas)} />
      </section>

      <section className="bloque" aria-labelledby="t-mp">
        <div className="bloque__head">
          <h2 id="t-mp" className="bloque__titulo">
            Link de pago
          </h2>
          <span className={`chip ${app.mp_link_pago ? 'chip--ok' : 'chip--alerta'}`}>{app.mp_link_pago ? 'listo' : 'sin link'}</span>
        </div>
        {app.mp_link_pago ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <p className="bajada" style={{ marginTop: 0 }}>
              Mandá este link por MD o ponelo en la landing. Cuando alguien paga, le llega el acceso por mail y aparece en Compradores.
            </p>
            <LinkCompartir url={app.mp_link_pago} />
            <p className="campo__ayuda">
              Pago único de {plata(app.precio, app.moneda)} · licencia <code>{app.slug}</code>. Si cambiás el precio, el link se descarta y
              creás uno nuevo.
            </p>
            {!isDemo && mp && <FormLinkPago appId={app.id} nuevo />}
          </div>
        ) : isDemo ? (
          <p className="bloque__sub">En modo demo no se crean links.</p>
        ) : mp ? (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <p className="bajada" style={{ marginTop: 0 }}>
              Crea en Mercado Pago un link de pago único de {plata(app.precio, app.moneda)} con el nombre de la app. El mismo link sirve para
              todos los compradores.
            </p>
            <FormLinkPago appId={app.id} />
          </div>
        ) : (
          <p className="bloque__sub">
            Cargá <code>MERCADOPAGO_ACCESS_TOKEN</code> en las variables de entorno para crear el link desde acá.
          </p>
        )}
      </section>

      {suscripcionesActivas && (
        <section className="bloque" aria-labelledby="t-plan">
          <div className="bloque__head">
            <h2 id="t-plan" className="bloque__titulo">
              Suscripción mensual
            </h2>
            <span className={`chip ${app.mp_plan_id ? 'chip--ok' : 'chip--alerta'}`}>{app.mp_plan_id ? 'plan activo' : 'sin plan'}</span>
          </div>
          {app.mp_plan_id ? (
            <LinkCompartir url={linkSuscripcion(app.mp_plan_id)} />
          ) : !isDemo && mp ? (
            <FormPlanMp appId={app.id} />
          ) : (
            <p className="bloque__sub">Sin plan de suscripción.</p>
          )}
        </section>
      )}

      <section className="bloque" aria-labelledby="t-ing">
        <div className="bloque__head">
          <h2 id="t-ing" className="bloque__titulo">
            Ingresos por mes
          </h2>
          <p className="bloque__sub">últimos 12 meses</p>
        </div>
        <GraficoColumnas
          titulo={`Ingresos por mes de ${app.nombre}`}
          categorias={serie.map((p) => mesCorto(p.mes))}
          series={[{ nombre: app.nombre, color: colorDeApp(app.id, d.apps), valores: serie.map((p) => p.ingresos) }]}
          formato="plata"
          vacio="Cuando esta app tenga su primera venta, la vas a ver acá."
        />
      </section>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-compradores">
          <div className="bloque__head">
            <h2 id="t-compradores" className="bloque__titulo">
              Compradores
            </h2>
            <Link href={`/compradores?app=${encodeURIComponent(app.slug)}`} className="bloque__sub">
              {licencias.length} en total
            </Link>
          </div>
          {licencias.length ? (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th scope="col">Mail</th>
                    <th scope="col">Compra</th>
                    <th scope="col">Licencia</th>
                  </tr>
                </thead>
                <tbody>
                  {licencias.slice(0, 12).map((l) => (
                    <tr key={l.id}>
                      <td>
                        <Link href={`/compradores/${l.user_id}`}>{l.email}</Link>
                      </td>
                      <td>{fecha(l.comprada_el)}</td>
                      <td>
                        <ChipLicencia estado={l.estado} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="bloque__sub">Nadie la compró todavía.</p>
          )}
        </section>

        <section className="bloque" aria-labelledby="t-editar">
          <div className="bloque__head">
            <h2 id="t-editar" className="bloque__titulo">
              Datos de la app
            </h2>
          </div>
          <FormApp app={app} suscripciones={suscripcionesActivas} />
        </section>
      </div>
    </div>
  );
}
