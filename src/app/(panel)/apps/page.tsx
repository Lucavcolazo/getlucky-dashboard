import Link from 'next/link';
import { ChipApp, Encabezado, Vacio } from '@/components/ui';
import { colorDeApp } from '@/lib/colores';
import { getDatos } from '@/lib/data';
import { numero, plata } from '@/lib/format';
import { porApp } from '@/lib/metrics';

export const metadata = { title: 'Apps' };

export default async function AppsPage() {
  const d = await getDatos();
  const filas = porApp(d);

  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps" titulo="Las apps." bajada="Cada microapp, su precio y cuánto deja por mes.">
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
                  <th scope="col" className="num">Activos</th>
                  <th scope="col" className="num">Recurrente</th>
                  <th scope="col" className="num">Cobrado 30 días</th>
                  <th scope="col" className="num">Bajas 90 días</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ app, activos, mrr, ingresos30, bajas90 }) => (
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
                    <td className="num">{plata(app.precio_mensual)}</td>
                    <td className="num">{numero(activos)}</td>
                    <td className="num">{plata(mrr)}</td>
                    <td className="num">{plata(ingresos30)}</td>
                    <td className="num">{numero(bajas90)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vacio
            titulo="Todavía no hay apps."
            texto="Creá la primera para empezar a cargar clientes y suscripciones."
            accion={{ href: '/apps/nueva', label: 'Crear app' }}
          />
        )}
      </section>
    </div>
  );
}
