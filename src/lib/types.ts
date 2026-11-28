export type EstadoApp = 'borrador' | 'proximamente' | 'disponible' | 'pausada';
export type Origen = 'meta_ads' | 'instagram' | 'referido' | 'organico' | 'otro';
export type EstadoSuscripcion = 'pendiente' | 'activa' | 'pausada' | 'cancelada';
export type EstadoPago = 'aprobado' | 'pendiente' | 'rechazado' | 'reembolsado';
export type MetodoPago = 'mercadopago' | 'transferencia' | 'efectivo' | 'otro';
export type EstadoLicencia = 'activa' | 'reembolsada';
export type TipoApp = 'unico' | 'mensual';

export interface App {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  /** precio de pago único */
  precio: number;
  tipo: TipoApp;
  /** para las apps por suscripción (desactivadas por ahora) */
  precio_mensual: number;
  moneda: string;
  estado: EstadoApp;
  url: string | null;
  mp_preference_id: string | null;
  mp_link_pago: string | null;
  mp_plan_id: string | null;
  created_at: string;
}

export interface Cliente {
  id: string;
  nombre: string;
  negocio: string | null;
  email: string | null;
  telefono: string | null;
  instagram: string | null;
  origen: Origen;
  notas: string | null;
  created_at: string;
}

export interface Suscripcion {
  id: string;
  cliente_id: string;
  app_id: string;
  estado: EstadoSuscripcion;
  precio_mensual: number;
  inicio: string;
  fin: string | null;
  mp_preapproval_id: string | null;
  created_at: string;
}

export interface Pago {
  id: string;
  suscripcion_id: string | null;
  cliente_id: string | null;
  app_id: string | null;
  monto: number;
  moneda: string;
  estado: EstadoPago;
  metodo: MetodoPago;
  /** mail del comprador */
  email: string | null;
  mp_payment_id: string | null;
  pagado_at: string;
  created_at: string;
}

/** core.licencias + el mail del usuario de Auth. `app` es el slug de la app. */
export interface Licencia {
  id: string;
  user_id: string;
  email: string;
  app: string;
  comprada_el: string;
  pago_id: string | null;
  estado: EstadoLicencia;
}

export interface Evento {
  id: string;
  tipo: string;
  fuente: 'mercadopago' | 'meta' | 'manual' | 'sistema';
  descripcion: string;
  created_at: string;
}

export interface Datos {
  apps: App[];
  clientes: Cliente[];
  suscripciones: Suscripcion[];
  pagos: Pago[];
  licencias: Licencia[];
  eventos: Evento[];
  /** algo de la base que falta configurar (por ejemplo, la migración 002) */
  aviso?: string;
}

export const ORIGENES: Record<Origen, string> = {
  meta_ads: 'Meta Ads',
  instagram: 'Instagram',
  referido: 'Referido',
  organico: 'Orgánico',
  otro: 'Otro',
};

export const ESTADOS_APP: Record<EstadoApp, string> = {
  borrador: 'borrador',
  proximamente: 'próximamente',
  disponible: 'disponible',
  pausada: 'pausada',
};

export const ESTADOS_SUSCRIPCION: Record<EstadoSuscripcion, string> = {
  pendiente: 'pendiente',
  activa: 'activa',
  pausada: 'pausada',
  cancelada: 'cancelada',
};

export const ESTADOS_PAGO: Record<EstadoPago, string> = {
  aprobado: 'aprobado',
  pendiente: 'pendiente',
  rechazado: 'rechazado',
  reembolsado: 'reembolsado',
};

export const ESTADOS_LICENCIA: Record<EstadoLicencia, string> = {
  activa: 'activa',
  reembolsada: 'reembolsada',
};

export const METODOS_PAGO: Record<MetodoPago, string> = {
  mercadopago: 'Mercado Pago',
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  otro: 'Otro',
};
