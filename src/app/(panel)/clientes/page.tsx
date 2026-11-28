import Link from 'next/link';
import { ChipSuscripcion, Encabezado, Vacio } from '@/components/ui';
import { getDatos } from '@/lib/data';
import { fecha, numero, plata } from '@/lib/format';
import type { EstadoSuscripcion, Origen } from '@/lib/types';
import { ORIGENES } from '@/lib/types';
import styles from './clientes.module.css';

export const metadata = { title: 'Clientes' };

type Filtros = { q?: string; app?: string; estado?: string; origen?: string };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const d = await getDatos();
  const q = (f.q ?? '').trim().toLowerCase();

  const filas = d.clientes
    .map((c) => {
      const subs = d.suscripciones.filter((s) => s.cliente_id === c.id);
      const activas = subs.filter((s) => s.estado === 'activa');
      // estado general del cliente: el "mejor" de sus suscripciones
      const orden: EstadoSuscripcion[] = ['activa', 'pausada', 'pendiente', 'cancelada'];
      const estado = orden.find((e) => subs.some((s) => s.estado === e));
      return { c, subs, estado, mrr: activas.reduce((t, s) => t + s.precio_mensual, 0) };
    })
    .filter(({ c, subs, estado }) => {
      if (q && ![c.nombre, c.negocio, c.email, c.instagram].some((v) => v?.toLowerCase().includes(q))) return false;
      if (f.app && !subs.some((s) => s.app_id === f.app)) return false;
      if (f.estado && estado !== f.estado) return false;
      if (f.origen && c.origen !== f.origen) return false;
      return true;
    });

  const appNombre = (id: string) => d.apps.find((a) => a.id === id)?.nombre ?? 'App';
  const hayFiltros = Boolean(q || f.app || f.estado || f.origen);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// clientes" titulo="Clientes." bajada="Quién usa cada app, desde cuándo y cómo llegó.">
        <Link href="/clientes/nuevo" className="btn btn--negro">
          Nuevo cliente
        </Link>
      </Encabezado>

      <form className={`bloque ${styles.filtros}`} role="search" aria-label="Filtrar clientes">
        <div className="campo">
          <label htmlFor="q">buscar</label>
          <input id="q" name="q" type="search" placeholder="Nombre, negocio, mail o @" defaultValue={f.q} />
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
            <option value="activa">activo</option>
            <option value="pausada">pausado</option>
            <option value="pendiente">pendiente</option>
            <option value="cancelada">dado de baja</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-origen">cómo llegó</label>
          <select id="f-origen" name="origen" defaultValue={f.origen ?? ''}>
            <option value="">Todos</option>
            {(Object.keys(ORIGENES) as Origen[]).map((o) => (
              <option key={o} value={o}>
                {ORIGENES[o]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.botones}>
          <button className="btn btn--negro" type="submit">
            Filtrar
          </button>
          {hayFiltros && (
            <Link className="btn btn--borde" href="/clientes">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <section className="bloque" aria-label="Lista de clientes">
        <p className="bloque__sub" style={{ marginBottom: '0.75rem' }}>
          {numero(filas.length)} {filas.length === 1 ? 'cliente' : 'clientes'}
        </p>
        {filas.length ? (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Cliente</th>
                  <th scope="col">Apps</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Cómo llegó</th>
                  <th scope="col" className="num">Paga por mes</th>
                  <th scope="col">Alta</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ c, subs, estado, mrr }) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/clientes/${c.id}`}>{c.nombre}</Link>
                      <span className="tabla__sub">{c.negocio ?? c.instagram ?? c.email}</span>
                    </td>
                    <td>{[...new Set(subs.map((s) => appNombre(s.app_id)))].join(', ') || '—'}</td>
                    <td>{estado ? <ChipSuscripcion estado={estado} /> : <span className="chip">sin app</span>}</td>
                    <td>{ORIGENES[c.origen]}</td>
                    <td className="num">{mrr ? plata(mrr) : '—'}</td>
                    <td>{fecha(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : hayFiltros ? (
          <Vacio titulo="Nada con esos filtros." texto="Probá con otra búsqueda o limpiá los filtros." />
        ) : (
          <Vacio
            titulo="Todavía no hay clientes."
            texto="Se cargan solos cuando alguien paga por Mercado Pago, o los podés agregar a mano."
            accion={{ href: '/clientes/nuevo', label: 'Agregar cliente' }}
          />
        )}
      </section>
    </div>
  );
}
