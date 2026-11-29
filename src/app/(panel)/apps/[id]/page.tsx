import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Copiar } from '@/components/Copiar';
import { BotonBorrarApp, FormApp, FormCheckoutPrueba, FormPlanMp } from '@/components/Formularios';
import { GraficoColumnas } from '@/components/Graficos';
import { ChipApp, ChipLicencia, Encabezado, Kpi } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { config, estadoConexiones, isDemo, suscripcionesActivas } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { fecha, mesCorto, numero, plata } from '@/lib/format';
import { linkSuscripcion } from '@/lib/mercadopago';
import { precioVenta } from '@/lib/types';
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
  const api = config.appUrl.replace(/\/$/, '');
  const mensual = app.tipo === 'mensual';
  const precio = precioVenta(app);
  const faltan = [!app.activa && 'activarla', precio <= 0 && (mensual ? 'ponerle precio por mes' : 'ponerle precio'), !app.url && 'cargar el link de la app'].filter(Boolean) as string[];
  const vendible = faltan.length === 0;
  const pre: React.CSSProperties = {
    margin: '0.5rem 0',
    padding: '0.85rem 1rem',
    borderRadius: 'var(--r-btn)',
    background: 'var(--negro)',
    color: 'var(--crema)',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.8125rem',
    lineHeight: 1.5,
    overflowX: 'auto',
    whiteSpace: 'pre',
  };

  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps / detalle" titulo={`${app.nombre}.`} bajada={app.descripcion}>
        <ChipApp app={app} />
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
            Checkout
          </h2>
          <ChipApp app={app} />
        </div>
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <p className="bajada" style={{ marginTop: 0 }}>
            La app pide el mail del comprador y llama al checkout. Mercado Pago cobra {plata(precio, app.moneda)}
            {mensual ? ' por mes (suscripción)' : ''}, vuelve{' '}
            {app.url ? (
              <>
                a <code>{app.url}</code>
              </>
            ) : (
              'al link de la app'
            )}{' '}
            y el webhook crea la licencia <code>{app.slug}</code> y manda el mail de
            compra.{mensual && ' Si la suscripción se pausa o se cancela, la licencia pasa a vencida.'}
          </p>
          {!vendible && (
            <p className="aviso aviso--info" role="status">
              Para venderla: {faltan.join(', ')}. Se edita abajo, en Datos de la app.
            </p>
          )}
          <div>
            <p className="campo__ayuda">Desde la microapp</p>
            <pre style={pre}>{`POST ${api}/api/checkout
{ "email": "comprador@mail.com", "app": "${app.slug}" }
→ { "url": "https://www.mercadopago.com.ar/checkout/…" }

POST ${api}/api/estado-compra
{ "email": "comprador@mail.com", "app": "${app.slug}" }
→ { "lista": true }`}</pre>
            <p className="campo__ayuda">
              Solo responde a pedidos que vienen {app.url ? `de ${new URL(app.url).origin}` : 'del link de la app'}. Al volver de Mercado Pago, la app
              recibe <code>?compra=exito</code>, <code>pendiente</code> o <code>error</code>.
            </p>
          </div>
          {!isDemo && mp && vendible && (
            <div>
              <p className="campo__ayuda">Probar una compra</p>
              <FormCheckoutPrueba appId={app.id} />
            </div>
          )}
        </div>
      </section>

      {suscripcionesActivas && (
        <section className="bloque" aria-labelledby="t-plan">
          <div className="bloque__head">
            <h2 id="t-plan" className="bloque__titulo">
              Suscripción mensual
            </h2>
            <span className={`chip ${app.mp_plan_id ? 'chip--ok' : 'chip--alerta'}`}>{app.mp_plan_id ? 'plan activo' : 'sin plan'}</span>
          </div>
          {mensual && (
            <p className="bloque__sub">
              No hace falta plan: cada suscripción se crea desde la app (&quot;Suscribirme&quot;), a nombre del mail con el que entró. El link del plan sirve
              solo para compartir por fuera, y ahí la licencia queda a nombre de la cuenta de Mercado Pago que paga.
            </p>
          )}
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
          {!isDemo && (
            <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid var(--linea-clara)', display: 'grid', gap: '0.6rem' }}>
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600 }}>Borrar la app</h3>
              <p className="campo__ayuda" style={{ margin: 0 }}>
                Para apps de prueba o que no van a salir. Si solo querés dejar de venderla, desmarcá &quot;Activa&quot;.
              </p>
              <div>
                <BotonBorrarApp
                  app={app}
                  licencias={licencias.length}
                  pagos={d.pagos.filter((p) => p.app_id === app.id).length}
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
