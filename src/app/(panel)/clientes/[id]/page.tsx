import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FormCliente, FormPago, FormSuscripcion } from '@/components/Formularios';
import { ChipPago, ChipSuscripcion, Encabezado, Kpi } from '@/components/ui';
import { cambiarEstadoSuscripcion } from '@/lib/actions';
import { isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { fecha, numero, plata } from '@/lib/format';
import { METODOS_PAGO, ORIGENES } from '@/lib/types';
import styles from '../clientes.module.css';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  return { title: d.clientes.find((c) => c.id === id)?.nombre ?? 'Cliente' };
}

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  const c = d.clientes.find((x) => x.id === id);
  if (!c) notFound();

  const subs = d.suscripciones.filter((s) => s.cliente_id === id).sort((a, b) => b.inicio.localeCompare(a.inicio));
  const pagos = d.pagos.filter((p) => p.cliente_id === id);
  const app = (aid: string | null) => d.apps.find((a) => a.id === aid);
  const totalPagado = pagos.filter((p) => p.estado === 'aprobado').reduce((t, p) => t + p.monto, 0);
  const mrr = subs.filter((s) => s.estado === 'activa').reduce((t, s) => t + s.precio_mensual, 0);
  const ig = c.instagram?.replace(/^@/, '');

  return (
    <div className="pagina">
      <Encabezado etiqueta="// clientes / ficha" titulo={`${c.nombre}.`} bajada={c.negocio ?? undefined}>
        {ig && (
          <a className="btn btn--naranja" href={`https://ig.me/m/${ig}`} target="_blank" rel="noopener">
            Mandar MD
          </a>
        )}
        <Link href="/clientes" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>

      <section className="grilla grilla--kpis" aria-label="Números del cliente">
        <Kpi label="Paga por mes" valor={mrr ? plata(mrr) : '—'} destacado />
        <Kpi label="Total pagado" valor={plata(totalPagado)} />
        <Kpi label="Pagos" valor={numero(pagos.length)} />
        <Kpi label="Cliente desde" valor={fecha(c.created_at)} />
      </section>

      <div className="grilla grilla--2">
        <section className="bloque" aria-labelledby="t-subs">
          <div className="bloque__head">
            <h2 id="t-subs" className="bloque__titulo">
              Suscripciones
            </h2>
          </div>
          {subs.length ? (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th scope="col">App</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="num">Precio</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/apps/${s.app_id}`}>{app(s.app_id)?.nombre}</Link>
                        <span className="tabla__sub">
                          desde {fecha(s.inicio)}
                          {s.fin && ` hasta ${fecha(s.fin)}`}
                        </span>
                      </td>
                      <td>
                        <ChipSuscripcion estado={s.estado} />
                      </td>
                      <td className="num">{plata(s.precio_mensual)}</td>
                      <td>
                        {!isDemo && (
                          <form action={cambiarEstadoSuscripcion} className={styles.accionesFila}>
                            <input type="hidden" name="id" value={s.id} />
                            {s.estado !== 'activa' && (
                              <button name="estado" value="activa">
                                Reactivar
                              </button>
                            )}
                            {s.estado === 'activa' && (
                              <button name="estado" value="pausada">
                                Pausar
                              </button>
                            )}
                            {s.estado !== 'cancelada' && (
                              <button name="estado" value="cancelada">
                                Dar de baja
                              </button>
                            )}
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="bloque__sub">Sin suscripciones todavía.</p>
          )}
          <h3 className="etiqueta" style={{ margin: '1.5rem 0 0.75rem' }}>
            // agregar suscripción
          </h3>
          <FormSuscripcion clienteId={c.id} apps={d.apps} />
        </section>

        <section className="bloque" aria-labelledby="t-datos">
          <div className="bloque__head">
            <h2 id="t-datos" className="bloque__titulo">
              Datos
            </h2>
          </div>
          <dl className={styles.ficha}>
            <div>
              <dt>instagram</dt>
              <dd>
                {ig ? (
                  <a href={`https://instagram.com/${ig}`} target="_blank" rel="noopener">
                    @{ig}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>mail</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd>
            </div>
            <div>
              <dt>teléfono</dt>
              <dd>{c.telefono ?? '—'}</dd>
            </div>
            <div>
              <dt>cómo llegó</dt>
              <dd>{ORIGENES[c.origen]}</dd>
            </div>
          </dl>
          <details style={{ marginTop: '1rem' }}>
            <summary className="btn btn--borde btn--chico">Editar datos</summary>
            <div style={{ marginTop: '1rem' }}>
              <FormCliente cliente={c} />
            </div>
          </details>
        </section>
      </div>

      <section className="bloque" aria-labelledby="t-pagos">
        <div className="bloque__head">
          <h2 id="t-pagos" className="bloque__titulo">
            Pagos
          </h2>
          <p className="bloque__sub">{plata(totalPagado)} aprobados</p>
        </div>
        {pagos.length ? (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">App</th>
                  <th scope="col">Método</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="num">Monto</th>
                </tr>
              </thead>
              <tbody>
                {pagos.slice(0, 24).map((p) => (
                  <tr key={p.id}>
                    <td>{fecha(p.pagado_at)}</td>
                    <td>{app(p.app_id)?.nombre ?? '—'}</td>
                    <td>{METODOS_PAGO[p.metodo]}</td>
                    <td>
                      <ChipPago estado={p.estado} />
                    </td>
                    <td className="num">{plata(p.monto, p.moneda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="bloque__sub">Sin pagos todavía.</p>
        )}
        <h3 className="etiqueta" style={{ margin: '1.5rem 0 0.75rem' }}>
          // registrar pago a mano
        </h3>
        <FormPago
          opciones={subs
            .filter((s) => s.estado !== 'cancelada')
            .map((s) => ({ id: s.id, label: `${app(s.app_id)?.nombre} · ${plata(s.precio_mensual)}`, precio: s.precio_mensual }))}
        />
      </section>
    </div>
  );
}
