const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('es-AR');
const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 });

export const plata = (n: number, moneda = 'ARS') =>
  moneda === 'ARS'
    ? ars.format(n)
    : new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda, maximumFractionDigits: 0 }).format(n);

export const numero = (n: number) => num.format(n);

export const plataCompacta = (n: number) => `$${compacto.format(n)}`;

export const porcentaje = (n: number, decimales = 1) =>
  `${(n * 100).toLocaleString('es-AR', { maximumFractionDigits: decimales, minimumFractionDigits: 0 })}%`;

export const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

export const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });

export const hace = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'recién';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
  return fecha(iso);
};

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** '2026-03' -> 'mar 26' */
export const mesCorto = (clave: string) => {
  const [y, m] = clave.split('-').map(Number);
  return `${MESES[m - 1]} ${String(y).slice(2)}`;
};
