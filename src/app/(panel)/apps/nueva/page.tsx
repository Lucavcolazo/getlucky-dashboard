import Link from 'next/link';
import { FormApp } from '@/components/Formularios';
import { Encabezado } from '@/components/ui';
import { suscripcionesActivas } from '@/lib/config';

export const metadata = { title: 'Nueva app' };

export default function NuevaAppPage() {
  return (
    <div className="pagina">
      <Encabezado etiqueta="// apps / nueva" titulo="Nueva app.">
        <Link href="/apps" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>
      <section className="bloque" style={{ maxWidth: 820 }}>
        <FormApp suscripciones={suscripcionesActivas} />
      </section>
    </div>
  );
}
