import Link from 'next/link';
import { ChipApp, Encabezado, Vacio } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { getDatos } from '@/lib/data';
import { numero, plata } from '@/lib/format';
import { ventasPorApp } from '@/lib/metrics';

export const metadata = { title: 'Apps' };

export default async function AppsPage() {
  const d = await getDatos();
  const filas = ventasPorApp(d);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps" titulo="Las apps." bajada="Cada microapp, su precio y cuánto vendió.">
        <Link href="/apps/nueva" className="btn btn--negro">
          Nueva app
        </Link>
      </Encabezado>

      <section className="bloque" aria-label="Lista de apps">
        {filas.length ? (
          <div className="tabla-wrap">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">App</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="num">Precio</th>
                  <th scope="col" className="num">Ventas</th>
                  <th scope="col" className="num">Ingresos</th>
                  <th scope="col" className="num">Ventas 30 días</th>
                  <th scope="col" className="num">Licencias activas</th>
                  <th scope="col">Link de pago</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ app, ventas, ingresos, ventas30, licenciasActivas }) => (
                  <tr key={app.id}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                        <span
                          aria-hidden="true"
                          style={{ width: 10, height: 10, borderRadius: 3, background: colorDeApp(app.id, d.apps), flex: 'none' }}
                        />
                        <Link href={`/apps/${app.id}`}>{app.nombre}</Link>
                      </span>
                      <span className="tabla__sub">{app.descripcion}</span>
                    </td>
                    <td>
                      <ChipApp estado={app.estado} />
                    </td>
                    <td className="num">{plata(app.precio)}</td>
                    <td className="num">{numero(ventas)}</td>
                    <td className="num">{plata(ingresos)}</td>
                    <td className="num">{numero(ventas30)}</td>
                    <td className="num">{numero(licenciasActivas)}</td>
                    <td>
                      <span className={`chip ${app.mp_link_pago ? 'chip--ok' : 'chip--alerta'}`}>{app.mp_link_pago ? 'listo' : 'sin link'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vacio
            titulo="Todavía no hay apps."
            texto="Creá la primera, generá su link de pago y mandalo por MD."
            accion={{ href: '/apps/nueva', label: 'Crear app' }}
          />
        )}
      </section>
    </div>
  );
}
