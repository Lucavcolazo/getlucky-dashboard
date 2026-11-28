import Link from 'next/link';
import { ChipLicencia, Encabezado, Vacio } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { getDatos } from '@/lib/data';
import { fecha, numero } from '@/lib/format';
import styles from '../clientes/clientes.module.css';

export const metadata = { title: 'Compradores' };

type Filtros = { q?: string; app?: string; estado?: string };

export default async function CompradoresPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const d = await getDatos();
  const q = (f.q ?? '').trim().toLowerCase();
  const app = (slug: string) => d.apps.find((a) => a.slug === slug);

  const filas = d.licencias.filter(
    (l) => (!q || l.email.toLowerCase().includes(q)) && (!f.app || l.app === f.app) && (!f.estado || l.estado === f.estado),
  );
  const compradores = new Set(filas.map((l) => l.user_id)).size;
  const hayFiltros = Boolean(q || f.app || f.estado);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// compradores" titulo="Compradores." bajada="Quién compró cada app, cuándo y si su licencia sigue activa.">
        <Link href="/compradores/dar" className="btn btn--negro">
          Dar licencia
        </Link>
      </Encabezado>

      {d.aviso && (
        <p className="aviso aviso--error" role="alert">
          {d.aviso}
        </p>
      )}

      <form className={`bloque ${styles.filtros}`} role="search" aria-label="Filtrar compradores">
        <div className="campo">
          <label htmlFor="q">buscar</label>
          <input id="q" name="q" type="search" placeholder="Mail" defaultValue={f.q} />
        </div>
        <div className="campo">
          <label htmlFor="f-app">app</label>
          <select id="f-app" name="app" defaultValue={f.app ?? ''}>
            <option value="">Todas</option>
            {d.apps.map((a) => (
              <option key={a.id} value={a.slug}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="f-estado">licencia</label>
          <select id="f-estado" name="estado" defaultValue={f.estado ?? ''}>
            <option value="">Todas</option>
            <option value="activa">activa</option>
            <option value="reembolsada">reembolsada</option>
          </select>
        </div>
        <div className={styles.botones}>
          <button className="btn btn--negro" type="submit">
            Filtrar
          </button>
          {hayFiltros && (
            <Link className="btn btn--borde" href="/compradores">
              Limpiar
            </Link>
          )}
        </div>
      </form>

      <section className="bloque" aria-label="Lista de compradores">
        <p className="bloque__sub" style={{ marginBottom: '0.75rem' }}>
          {numero(compradores)} {compradores === 1 ? 'comprador' : 'compradores'} · {numero(filas.length)}{' '}
          {filas.length === 1 ? 'licencia' : 'licencias'}
        </p>
        {filas.length ? (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Mail</th>
                  <th scope="col">App</th>
                  <th scope="col">Fecha de compra</th>
                  <th scope="col">Licencia</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((l) => {
                  const a = app(l.app);
                  return (
                    <tr key={l.id}>
                      <td>
                        <Link href={`/compradores/${l.user_id}`}>{l.email}</Link>
                        {!l.pago_id && <span className="tabla__sub">dada a mano</span>}
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                          {a && (
                            <span
                              aria-hidden="true"
                              style={{ width: 10, height: 10, borderRadius: 3, background: colorDeApp(a.id, d.apps), flex: 'none' }}
                            />
                          )}
                          {a?.nombre ?? l.app}
                        </span>
                      </td>
                      <td>{fecha(l.comprada_el)}</td>
                      <td>
                        <ChipLicencia estado={l.estado} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : hayFiltros ? (
          <Vacio titulo="Nada con esos filtros." texto="Probá con otra búsqueda o limpiá los filtros." />
        ) : (
          <Vacio
            titulo="Todavía no hay compradores."
            texto="Aparecen solos cuando alguien paga con el link de Mercado Pago. Para pilotos o regalos, dales la licencia a mano."
            accion={{ href: '/compradores/dar', label: 'Dar licencia' }}
          />
        )}
      </section>
    </div>
  );
}
