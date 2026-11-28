import Link from 'next/link';
import { FormDarLicencia } from '@/components/Formularios';
import { Encabezado } from '@/components/ui';
import { getDatos } from '@/lib/data';

export const metadata = { title: 'Dar licencia' };

export default async function DarLicenciaPage({ searchParams }: { searchParams: Promise<{ email?: string; app?: string }> }) {
  const f = await searchParams;
  const d = await getDatos();
  return (
    <div className="pagina">
      <Encabezado
        etiqueta="// compradores / dar licencia"
        titulo="Dar licencia."
        bajada="Para pilotos, regalos o pagos por transferencia. La app queda desbloqueada para ese mail."
      >
        <Link href="/compradores" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>
      <section className="bloque" style={{ maxWidth: 820 }}>
        <FormDarLicencia apps={d.apps} email={f.email} appId={d.apps.find((a) => a.id === f.app || a.slug === f.app)?.id} />
      </section>
    </div>
  );
}
