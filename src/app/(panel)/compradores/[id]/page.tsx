import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BotonRevocar } from '@/components/Formularios';
import { ChipLicencia, ChipPago, Encabezado, Kpi } from '@/components/ui';
import { isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { fecha, numero, plata } from '@/lib/format';
import { METODOS_PAGO } from '@/lib/types';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  return { title: d.licencias.find((l) => l.user_id === id)?.email ?? 'Comprador' };
}

export default async function CompradorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDatos();
  const licencias = d.licencias.filter((l) => l.user_id === id);
  if (!licencias.length) notFound();

  const email = licencias[0].email;
  const pagos = d.pagos.filter((p) => p.email?.toLowerCase() === email.toLowerCase());
  const app = (slug: string) => d.apps.find((a) => a.slug === slug);
  const appPorId = (aid: string | null) => d.apps.find((a) => a.id === aid);
  const total = pagos.filter((p) => p.estado === 'aprobado').reduce((t, p) => t + p.monto, 0);
  const primera = licencias.map((l) => l.comprada_el).sort()[0];

  return (
    <div className="pagina">
      <Encabezado etiqueta="// compradores / ficha" titulo={email} chico bajada={`Compra desde el ${fecha(primera)}.`}>
        <Link href={`/compradores/dar?email=${encodeURIComponent(email)}`} className="btn btn--negro">
          Dar licencia
        </Link>
        <Link href="/compradores" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>

      <section className="grilla grilla--kpis" aria-label="Números del comprador">
        <Kpi label="Total pagado" valor={plata(total)} destacado />
        <Kpi label="Licencias activas" valor={numero(licencias.filter((l) => l.estado === 'activa').length)} />
        <Kpi label="Pagos" valor={numero(pagos.length)} />
      </section>

      <section className="bloque" aria-labelledby="t-lic">
        <div className="bloque__head">
          <h2 id="t-lic" className="bloque__titulo">
            Licencias
          </h2>
        </div>
        <div className="tabla-wrap">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">App</th>
                <th scope="col">Fecha de compra</th>
                <th scope="col">Licencia</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {licencias.map((l) => {
                const a = app(l.app);
                return (
                  <tr key={l.id}>
                    <td>
                      {a ? <Link href={`/apps/${a.id}`}>{a.nombre}</Link> : l.app}
                      <span className="tabla__sub">{l.pago_id ? `pago ${l.pago_id}` : 'dada a mano'}</span>
                    </td>
                    <td>{fecha(l.comprada_el)}</td>
                    <td>
                      <ChipLicencia estado={l.estado} />
                    </td>
                    <td>
                      {isDemo ? null : l.estado === 'activa' ? (
                        <BotonRevocar licenciaId={l.id} email={email} app={a?.nombre ?? l.app} />
                      ) : (
                        <Link
                          className="btn btn--borde btn--chico"
                          href={`/compradores/dar?email=${encodeURIComponent(email)}&app=${encodeURIComponent(l.app)}`}
                        >
                          Volver a dar
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bloque" aria-labelledby="t-pagos">
        <div className="bloque__head">
          <h2 id="t-pagos" className="bloque__titulo">
            Pagos
          </h2>
          <p className="bloque__sub">{plata(total)} aprobados</p>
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
                  <th scope="col" className="num">
                    Monto
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id}>
                    <td>{fecha(p.pagado_at)}</td>
                    <td>{appPorId(p.app_id)?.nombre ?? '—'}</td>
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
          <p className="bloque__sub">Sin pagos: sus licencias se las diste a mano.</p>
        )}
      </section>
    </div>
  );
}
