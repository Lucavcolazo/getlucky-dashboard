import Link from 'next/link';
import { FormCliente } from '@/components/Formularios';
import { Encabezado } from '@/components/ui';

export const metadata = { title: 'Nuevo cliente' };

export default function NuevoClientePage() {
  return (
    <div className="pagina">
      <Encabezado etiqueta="// clientes / nuevo" titulo="Nuevo cliente.">
        <Link href="/clientes" className="btn btn--borde">
          Volver
        </Link>
      </Encabezado>
      <section className="bloque" style={{ maxWidth: 820 }}>
        <FormCliente />
      </section>
    </div>
  );
}
