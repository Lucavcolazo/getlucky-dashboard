import Link from 'next/link';
import { ChipLicencia, Encabezado, Vacio } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { getDatos } from '@/lib/data';
import { fecha, numero } from '@/lib/format';
import styles from '../clientes/clientes.module.css';
import estilos from './compradores.module.css';

export const metadata = { title: 'Compradores' };

type Filtros = { q?: string; app?: string; estado?: string };

export default async function CompradoresPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const d = await getDatos();
  const q = (f.q ?? '').trim().toLowerCase();
  const app = (slug: string) => d.apps.find((a) => a.slug === slug);

  // Una fila por comprador (mail), con todas sus licencias: puede tener varias apps.
  const porComprador = new Map<string, typeof d.licencias>();
  for (const l of d.licencias) porComprador.set(l.user_id, [...(porComprador.get(l.user_id) ?? []), l]);
  const filas = [...porComprador.values()]
    .filter(
      (lics) =>
        (!q || lics[0].email.toLowerCase().includes(q)) &&
        (!f.app || lics.some((l) => l.app === f.app)) &&
        (!f.estado || lics.some((l) => l.estado === f.estado)),
    )
    .map((lics) => {
      const orden = [...lics].sort((x, y) => y.comprada_el.localeCompare(x.comprada_el));
      return { userId: lics[0].user_id, email: lics[0].email, licencias: orden, ultima: orden[0].comprada_el };
    })
    .sort((x, y) => y.ultima.localeCompare(x.ultima));
  const compradores = filas.length;
  const totalLicencias = filas.reduce((t, x) => t + x.licencias.length, 0);
  const hayFiltros = Boolean(q || f.app || f.estado);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// compradores" titulo="Compradores." bajada="Cada comprador con todas sus apps: cuándo las compró y si la licencia sigue activa.">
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
            <option value="vencida">vencida</option>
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
          {numero(compradores)} {compradores === 1 ? 'comprador' : 'compradores'} · {numero(totalLicencias)}{' '}
          {totalLicencias === 1 ? 'licencia' : 'licencias'}
        </p>
        {filas.length ? (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Mail</th>
                  <th scope="col">Licencias</th>
                  <th scope="col">Última compra</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((c) => (
                  <tr key={c.userId}>
                    <td>
                      <Link href={`/compradores/${c.userId}`}>{c.email}</Link>
                      <span className="tabla__sub">
                        {c.licencias.length} {c.licencias.length === 1 ? 'app' : 'apps'}
                      </span>
                    </td>
                    <td>
                      <ul className={estilos.licencias}>
                        {c.licencias.map((l) => {
                          const a = app(l.app);
                          return (
                            <li key={l.id}>
                              <span
                                aria-hidden="true"
                                className={estilos.swatch}
                                style={{ background: a ? colorDeApp(a.id, d.apps) : 'var(--linea-clara)' }}
                              />
                              <span className={estilos.app}>{a?.nombre ?? l.app}</span>
                              <ChipLicencia estado={l.estado} />
                              <span className="tabla__sub">
                                {fecha(l.comprada_el)}
                                {!l.pago_id && ' · dada a mano'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                    <td>{fecha(c.ultima)}</td>
                  </tr>
                ))}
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
