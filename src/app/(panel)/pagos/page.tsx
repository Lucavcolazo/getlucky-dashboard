import Link from 'next/link';
import { FormPago } from '@/components/Formularios';
import { ChipPago, Encabezado, Kpi, Vacio } from '@/components/ui';
import { suscripcionesActivas } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { fecha, mesCorto, numero, plata } from '@/lib/format';
import { ultimosMeses } from '@/lib/metrics';
import type { EstadoPago, MetodoPago } from '@/lib/types';
import { ESTADOS_PAGO, METODOS_PAGO } from '@/lib/types';
import styles from '../clientes/clientes.module.css';

export const metadata = { title: 'Pagos' };

type Filtros = { estado?: string; metodo?: string; mes?: string; app?: string; revisar?: string };

export default async function PagosPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const d = await getDatos();
  const meses = ultimosMeses(12).reverse();

  const conLicencia = new Set(d.licencias.map((l) => l.pago_id).filter(Boolean));
  const sinLicencia = (p: (typeof d.pagos)[number]) => p.estado === 'aprobado' && p.mp_payment_id && !conLicencia.has(p.mp_payment_id);
  const pagos = d.pagos.filter(
    (p) =>
      (!f.estado || p.estado === f.estado) &&
      (!f.metodo || p.metodo === f.metodo) &&
      (!f.app || p.app_id === f.app) &&
      (!f.revisar || sinLicencia(p)) &&
      (!f.mes || p.pagado_at.slice(0, 7) === f.mes),
  );
  const comprador = (email: string | null) => (email ? d.licencias.find((l) => l.email.toLowerCase() === email.toLowerCase()) : undefined);
  const aprobados = pagos.filter((p) => p.estado === 'aprobado');
  const total = aprobados.reduce((t, p) => t + p.monto, 0);
  const cliente = (id: string | null) => d.clientes.find((c) => c.id === id);
  const app = (id: string | null) => d.apps.find((a) => a.id === id);
  const hayFiltros = Boolean(f.estado || f.metodo || f.mes || f.app || f.revisar);

  const opciones = d.suscripciones
    .filter((s) => s.estado !== 'cancelada')
    .map((s) => ({
      id: s.id,
      label: `${cliente(s.cliente_id)?.nombre ?? 'Cliente'} · ${app(s.app_id)?.nombre ?? 'App'}`,
      precio: s.precio_mensual,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="pagina">
      <Encabezado
        etiqueta="// pagos"
        titulo="Pagos."
        bajada="Cada venta de pago único. Los de Mercado Pago entran solos; los de transferencia se cargan al dar la licencia."
      >
        <Link href="/compradores/dar" className="btn btn--borde">
          Dar licencia
        </Link>
      </Encabezado>

      {f.revisar && (
        <p className="aviso aviso--info" role="status">
          Pagos aprobados que no tienen licencia: puede ser un pago repetido de alguien que ya tenía la app, o un error del webhook
          (mirá la actividad del Resumen). Si corresponde, dale la licencia a mano.
        </p>
      )}

      <section className="grilla grilla--kpis" aria-label="Totales">
        <Kpi label={hayFiltros ? 'Cobrado (filtrado)' : 'Cobrado en total'} valor={plata(total)} destacado />
        <Kpi label="Ventas" valor={numero(aprobados.length)} />
        <Kpi label="Rechazados" valor={numero(pagos.filter((p) => p.estado === 'rechazado').length)} />
        <Kpi label="Pendientes" valor={numero(pagos.filter((p) => p.estado === 'pendiente').length)} />
      </section>

      <form className={`bloque ${styles.filtros}`} role="search" aria-label="Filtrar pagos">
        <div className="campo">
          <label htmlFor="f-mes">mes</label>
          <select id="f-mes" name="mes" defaultValue={f.mes ?? ''}>
            <option value="">Todos</option>
            {meses.map((m) => (
              <option key={m} value={m}>
                {mesCorto(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-app">app</label>
          <select id="f-app" name="app" defaultValue={f.app ?? ''}>
            <option value="">Todas</option>
            {d.apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-estado">estado</label>
          <select id="f-estado" name="estado" defaultValue={f.estado ?? ''}>
            <option value="">Todos</option>
            {(Object.keys(ESTADOS_PAGO) as EstadoPago[]).map((e) => (
              <option key={e} value={e}>
                {ESTADOS_PAGO[e]}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-metodo">método</label>
          <select id="f-metodo" name="metodo" defaultValue={f.metodo ?? ''}>
            <option value="">Todos</option>
            {(Object.keys(METODOS_PAGO) as MetodoPago[]).map((m) => (
              <option key={m} value={m}>
                {METODOS_PAGO[m]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.botones}>
          <button className="btn btn--negro" type="submit">
            Filtrar
          </button>
          {hayFiltros && (
            <Link className="btn btn--borde" href="/pagos">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <div className={suscripcionesActivas ? 'grilla grilla--principal' : 'grilla'}>
        <section className="bloque" aria-label="Lista de pagos">
          {pagos.length ? (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Comprador</th>
                    <th scope="col">App</th>
                    <th scope="col">Método</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="num">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {pagos.slice(0, 100).map((p) => {
                    const c = comprador(p.email);
                    return (
                    <tr key={p.id}>
                      <td>
                        {fecha(p.pagado_at)}
                        {p.mp_payment_id && <span className="tabla__sub">#{p.mp_payment_id}</span>}
                      </td>
                      <td>
                        {c ? (
                          <Link href={`/compradores/${c.user_id}`}>{p.email}</Link>
                        ) : p.cliente_id && suscripcionesActivas ? (
                          <Link href={`/clientes/${p.cliente_id}`}>{cliente(p.cliente_id)?.nombre ?? 'Cliente'}</Link>
                        ) : (
                          (p.email ?? '—')
                        )}
                        {sinLicencia(p) && <span className="tabla__sub">sin licencia</span>}
                      </td>
                      <td>{app(p.app_id)?.nombre ?? '—'}</td>
                      <td>{METODOS_PAGO[p.metodo]}</td>
                      <td>
                        <ChipPago estado={p.estado} />
                      </td>
                      <td className="num">{plata(p.monto, p.moneda)}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
              {pagos.length > 100 && <p className="bloque__sub">Mostrando los últimos 100. Filtrá por mes para ver el resto.</p>}
            </div>
          ) : (
            <Vacio
              titulo={hayFiltros ? 'Nada con esos filtros.' : 'Todavía no hay pagos.'}
              texto={hayFiltros ? 'Probá con otro mes o estado.' : 'Cuando alguien pague con el link de una app, el pago aparece acá solo.'}
            />
          )}
        </section>

        {suscripcionesActivas && (
          <section className="bloque" aria-labelledby="t-registrar">
            <div className="bloque__head">
              <h2 id="t-registrar" className="bloque__titulo">
                Registrar pago de suscripción
              </h2>
            </div>
            <FormPago opciones={opciones} />
          </section>
        )}
      </div>
    </div>
  );
}
