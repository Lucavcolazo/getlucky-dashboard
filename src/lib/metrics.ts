// Métricas calculadas a partir de las filas. Funciones puras: sirven igual para
// los datos reales y para el modo demo.
import type { App, Datos, Origen, Pago, Suscripcion } from './types';

export const claveMes = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Las últimas `n` claves de mes, de la más vieja a la actual. */
export function ultimosMeses(n: number, hoy = new Date()) {
  return Array.from({ length: n }, (_, i) => claveMes(new Date(hoy.getFullYear(), hoy.getMonth() - (n - 1 - i), 1)));
}

const finDeMes = (clave: string) => {
  const [y, m] = clave.split('-').map(Number);
  return new Date(y, m, 0, 23, 59, 59);
};

/** ¿La suscripción estaba vigente (pagando) en esa fecha? */
function vigente(s: Suscripcion, fecha: Date) {
  if (s.estado === 'pendiente') return false;
  const inicio = new Date(s.inicio);
  if (inicio > fecha) return false;
  if (s.fin && new Date(s.fin) <= fecha) return false;
  if (s.estado === 'pausada' && !s.fin) return false;
  return true;
}

export const activas = (subs: Suscripcion[]) => subs.filter((s) => s.estado === 'activa');

export const mrr = (subs: Suscripcion[]) => activas(subs).reduce((t, s) => t + s.precio_mensual, 0);

export interface PuntoMes {
  mes: string;
  ingresos: number;
  mrr: number;
  altas: number;
  bajas: number;
  activos: number;
}

export function serieMensual(d: Datos, meses = 12): PuntoMes[] {
  return ultimosMeses(meses).map((mes) => {
    const fin = finDeMes(mes);
    const vig = d.suscripciones.filter((s) => vigente(s, fin));
    return {
      mes,
      ingresos: d.pagos
        .filter((p) => p.estado === 'aprobado' && p.pagado_at.slice(0, 7) === mes)
        .reduce((t, p) => t + p.monto, 0),
      mrr: vig.reduce((t, s) => t + s.precio_mensual, 0),
      altas: d.suscripciones.filter((s) => s.inicio.slice(0, 7) === mes).length,
      bajas: d.suscripciones.filter((s) => s.fin && s.fin.slice(0, 7) === mes).length,
      activos: new Set(vig.map((s) => s.cliente_id)).size,
    };
  });
}

export interface Resumen {
  mrr: number;
  mrrAnterior: number;
  clientesActivos: number;
  clientesActivosAnterior: number;
  ingresosMes: number;
  ingresosMesAnterior: number;
  altasMes: number;
  altasMesAnterior: number;
  bajasMes: number;
  churn: number; // bajas del mes / activas al cierre del mes anterior
  arpu: number;
  pagosPendientes: number;
  pagosRechazadosMes: number;
}

export function resumen(d: Datos): Resumen {
  const serie = serieMensual(d, 2);
  const [ant, act] = serie;
  const actuales = activas(d.suscripciones);
  const clientesActivos = new Set(actuales.map((s) => s.cliente_id)).size;
  const valorMrr = mrr(d.suscripciones);
  const mes = claveMes(new Date());
  const activasAntes = d.suscripciones.filter((s) => vigente(s, finDeMes(ant.mes))).length;

  return {
    mrr: valorMrr,
    mrrAnterior: ant.mrr,
    clientesActivos,
    clientesActivosAnterior: ant.activos,
    ingresosMes: act.ingresos,
    ingresosMesAnterior: ant.ingresos,
    altasMes: act.altas,
    altasMesAnterior: ant.altas,
    bajasMes: act.bajas,
    churn: activasAntes ? act.bajas / activasAntes : 0,
    arpu: clientesActivos ? valorMrr / clientesActivos : 0,
    pagosPendientes: d.pagos.filter((p) => p.estado === 'pendiente').length,
    pagosRechazadosMes: d.pagos.filter((p) => p.estado === 'rechazado' && p.pagado_at.slice(0, 7) === mes).length,
  };
}

export interface FilaApp {
  app: App;
  activos: number;
  mrr: number;
  ingresos30: number;
  bajas90: number;
}

export function porApp(d: Datos): FilaApp[] {
  const hace30 = Date.now() - 30 * 86400000;
  const hace90 = Date.now() - 90 * 86400000;
  return d.apps.map((app) => {
    const subs = d.suscripciones.filter((s) => s.app_id === app.id);
    return {
      app,
      activos: activas(subs).length,
      mrr: mrr(subs),
      ingresos30: d.pagos
        .filter((p) => p.app_id === app.id && p.estado === 'aprobado' && new Date(p.pagado_at).getTime() >= hace30)
        .reduce((t, p) => t + p.monto, 0),
      bajas90: subs.filter((s) => s.fin && new Date(s.fin).getTime() >= hace90).length,
    };
  });
}

export interface FilaOrigen {
  origen: Origen;
  clientes: number;
  activos: number;
  mrr: number;
}

export function porOrigen(d: Datos): FilaOrigen[] {
  const orden: Origen[] = ['meta_ads', 'instagram', 'referido', 'organico', 'otro'];
  return orden
    .map((origen) => {
      const ids = new Set(d.clientes.filter((c) => c.origen === origen).map((c) => c.id));
      const subs = activas(d.suscripciones).filter((s) => ids.has(s.cliente_id));
      return {
        origen,
        clientes: ids.size,
        activos: new Set(subs.map((s) => s.cliente_id)).size,
        mrr: subs.reduce((t, s) => t + s.precio_mensual, 0),
      };
    })
    .filter((f) => f.clientes > 0);
}

// ---------------------------------------------------------------------------
// Pago único (el modelo actual): una venta = un pago aprobado.
// ---------------------------------------------------------------------------

export const ventas = (pagos: Pago[]) => pagos.filter((p) => p.estado === 'aprobado');

const sumar = (pagos: Pago[]) => pagos.reduce((t, p) => t + p.monto, 0);

export interface PuntoVentas {
  mes: string;
  ventas: number;
  ingresos: number;
}

export function ventasPorMes(d: Datos, meses = 12, appId?: string): PuntoVentas[] {
  const base = ventas(d.pagos).filter((p) => !appId || p.app_id === appId);
  return ultimosMeses(meses).map((mes) => {
    const delMes = base.filter((p) => p.pagado_at.slice(0, 7) === mes);
    return { mes, ventas: delMes.length, ingresos: sumar(delMes) };
  });
}

export interface ResumenVentas {
  ventasMes: number;
  ventasMesAnterior: number;
  ingresosMes: number;
  ingresosMesAnterior: number;
  ticketMes: number;
  ticketMesAnterior: number;
  licenciasActivas: number;
  licenciasManuales: number;
  pagosPendientes: number;
  /** pagos aprobados de Mercado Pago que no tienen licencia (revisar el webhook o darla a mano) */
  pagosSinLicencia: Pago[];
}

export function resumenVentas(d: Datos): ResumenVentas {
  const [ant, act] = ventasPorMes(d, 2);
  const activas = d.licencias.filter((l) => l.estado === 'activa');
  const conLicencia = new Set(d.licencias.map((l) => l.pago_id).filter(Boolean));
  return {
    ventasMes: act.ventas,
    ventasMesAnterior: ant.ventas,
    ingresosMes: act.ingresos,
    ingresosMesAnterior: ant.ingresos,
    ticketMes: act.ventas ? act.ingresos / act.ventas : 0,
    ticketMesAnterior: ant.ventas ? ant.ingresos / ant.ventas : 0,
    licenciasActivas: activas.length,
    licenciasManuales: activas.filter((l) => !l.pago_id).length,
    pagosPendientes: d.pagos.filter((p) => p.estado === 'pendiente').length,
    pagosSinLicencia: ventas(d.pagos).filter((p) => p.mp_payment_id && !conLicencia.has(p.mp_payment_id)),
  };
}

export interface FilaVentasApp {
  app: App;
  ventas: number;
  ingresos: number;
  ventas30: number;
  licenciasActivas: number;
}

/** Ventas e ingresos de cada app. `desde` limita el período (por defecto, todo). */
export function ventasPorApp(d: Datos, desde = 0): FilaVentasApp[] {
  const hace30 = Date.now() - 30 * 86400000;
  return d.apps.map((app) => {
    const deLaApp = ventas(d.pagos).filter((p) => p.app_id === app.id);
    const periodo = deLaApp.filter((p) => new Date(p.pagado_at).getTime() >= desde);
    return {
      app,
      ventas: periodo.length,
      ingresos: sumar(periodo),
      ventas30: deLaApp.filter((p) => new Date(p.pagado_at).getTime() >= hace30).length,
      licenciasActivas: d.licencias.filter((l) => l.app === app.slug && l.estado === 'activa').length,
    };
  });
}

export const inicioDeMes = (hoy = new Date()) => new Date(hoy.getFullYear(), hoy.getMonth(), 1).getTime();

/** Variación relativa entre dos valores (null si no hay base). */
export const variacion = (actual: number, anterior: number) => (anterior ? (actual - anterior) / anterior : null);
