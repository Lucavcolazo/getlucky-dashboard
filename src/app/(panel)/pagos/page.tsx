import Link from 'next/link';
import { FormPago } from '@/components/Formularios';
import { ChipPago, Encabezado, Kpi, Vacio } from '@/components/ui';
import { getDatos } from '@/lib/data';
import { fecha, mesCorto, numero, plata } from '@/lib/format';
import { ultimosMeses } from '@/lib/metrics';
import type { EstadoPago, MetodoPago } from '@/lib/types';
import { ESTADOS_PAGO, METODOS_PAGO } from '@/lib/types';
import styles from '../clientes/clientes.module.css';

export const metadata = { title: 'Pagos' };

type Filtros = { estado?: string; metodo?: string; mes?: string };

export default async function PagosPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const d = await getDatos();
  const meses = ultimosMeses(12).reverse();

  const pagos = d.pagos.filter(
    (p) =>
      (!f.estado || p.estado === f.estado) &&
      (!f.metodo || p.metodo === f.metodo) &&
      (!f.mes || p.pagado_at.slice(0, 7) === f.mes),
  );
  const aprobados = pagos.filter((p) => p.estado === 'aprobado');
  const total = aprobados.reduce((t, p) => t + p.monto, 0);
  const cliente = (id: string | null) => d.clientes.find((c) => c.id === id);
  const app = (id: string | null) => d.apps.find((a) => a.id === id);
  const hayFiltros = Boolean(f.estado || f.metodo || f.mes);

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
        bajada="Los de Mercado Pago entran solos. Los de transferencia o efectivo los registrás acá."
      />

      <section className="grilla grilla--kpis" aria-label="Totales">
        <Kpi label={hayFiltros ? 'Cobrado (filtrado)' : 'Cobrado en total'} valor={plata(total)} destacado />
        <Kpi label="Pagos aprobados" valor={numero(aprobados.length)} />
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

      <div className="grilla grilla--principal">
        <section className="bloque" aria-label="Lista de pagos">
          {pagos.length ? (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Cliente</th>
                    <th scope="col">Método</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="num">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {pagos.slice(0, 100).map((p) => (
                    <tr key={p.id}>
                      <td>{fecha(p.pagado_at)}</td>
                      <td>
                        {p.cliente_id ? <Link href={`/clientes/${p.cliente_id}`}>{cliente(p.cliente_id)?.nombre ?? 'Cliente'}</Link> : '—'}
                        <span className="tabla__sub">{app(p.app_id)?.nombre}</span>
                      </td>
                      <td>{METODOS_PAGO[p.metodo]}</td>
                      <td>
                        <ChipPago estado={p.estado} />
                      </td>
                      <td className="num">{plata(p.monto, p.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pagos.length > 100 && <p className="bloque__sub">Mostrando los últimos 100. Filtrá por mes para ver el resto.</p>}
            </div>
          ) : (
            <Vacio
              titulo={hayFiltros ? 'Nada con esos filtros.' : 'Todavía no hay pagos.'}
              texto={hayFiltros ? 'Probá con otro mes o estado.' : 'Cuando conectes Mercado Pago, cada cobro aparece acá solo.'}
            />
          )}
        </section>

        <section className="bloque" aria-labelledby="t-registrar">
          <div className="bloque__head">
            <h2 id="t-registrar" className="bloque__titulo">
              Registrar pago
            </h2>
          </div>
          <FormPago opciones={opciones} />
        </section>
      </div>
    </div>
  );
}
