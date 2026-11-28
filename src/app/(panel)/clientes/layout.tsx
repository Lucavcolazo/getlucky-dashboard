import { redirect } from 'next/navigation';
import { suscripcionesActivas } from '@/lib/config';

// Clientes y suscripciones quedan guardados para las apps por suscripción.
// Mientras estén apagadas (SUSCRIPCIONES_ACTIVAS), esta sección lleva a Compradores.
export default function ClientesLayout({ children }: { children: React.ReactNode }) {
  if (!suscripcionesActivas) redirect('/compradores');
  return children;
}
