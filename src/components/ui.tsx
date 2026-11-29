import Link from 'next/link';
import { porcentaje } from '@/lib/format';
import type { EstadoLicencia, EstadoPago, EstadoSuscripcion } from '@/lib/types';
import { ESTADOS_LICENCIA, ESTADOS_PAGO, ESTADOS_SUSCRIPCION, precioVenta } from '@/lib/types';
import styles from './ui.module.css';

export function Encabezado({
  titulo,
  bajada,
  chico = false,
  children,
}: {
  /** se acepta por compatibilidad; ya no se muestra (el título habla solo) */
  etiqueta?: string;
  titulo: string;
  bajada?: string;
  /** títulos largos, como un mail */
  chico?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="pagina__head">
      <div>
        <h1 className={chico ? 'titulo titulo--chico' : 'titulo'}>{titulo}</h1>
        {bajada && <p className="bajada">{bajada}</p>}
      </div>
      {children && <div className={styles.acciones}>{children}</div>}
    </div>
  );
}

/**
 * Tarjeta de métrica: etiqueta, valor y variación contra el período anterior.
 * `subirEsBueno` decide el color de la variación (las bajas suben = malo).
 */
export function Kpi({
  label,
  valor,
  variacion,
  periodo = 'vs mes anterior',
  subirEsBueno = true,
  detalle,
  destacado = false,
}: {
  label: string;
  valor: string;
  variacion?: number | null;
  periodo?: string;
  subirEsBueno?: boolean;
  detalle?: string;
  destacado?: boolean;
}) {
  let delta: React.ReactNode = null;
  if (variacion !== undefined && variacion !== null) {
    const sube = variacion > 0;
    const igual = Math.abs(variacion) < 0.0005;
    const bueno = igual ? null : sube === subirEsBueno;
    delta = (
      <p className={styles.delta} data-tono={bueno === null ? 'neutro' : bueno ? 'bueno' : 'malo'}>
        <span aria-hidden="true">{igual ? '=' : sube ? '↑' : '↓'}</span>
        {igual ? 'sin cambios' : `${sube ? '+' : '−'}${porcentaje(Math.abs(variacion))}`}
        <span className={styles.periodo}>{periodo}</span>
      </p>
    );
  }
  return (
    <div className={`bloque ${styles.kpi}`} data-destacado={destacado || undefined}>
      <p className={styles.kpiLabel}>{label}</p>
      <p className={styles.kpiValor}>{valor}</p>
      {delta}
      {detalle && <p className={styles.periodo}>{detalle}</p>}
    </div>
  );
}

const tonoSub: Record<EstadoSuscripcion, string> = {
  activa: 'chip--ok',
  pendiente: 'chip--alerta',
  pausada: 'chip--alerta',
  cancelada: 'chip--error',
};

const tonoPago: Record<EstadoPago, string> = {
  aprobado: 'chip--ok',
  pendiente: 'chip--alerta',
  rechazado: 'chip--error',
  reembolsado: '',
};

/** Si la app se puede comprar. Activa pero sin precio o sin link: no se puede vender todavía. */
export const ChipApp = ({ app }: { app: { activa: boolean; precio: number; tipo?: string; precio_mensual?: number; url: string | null } }) => {
  if (!app.activa) return <span className="chip">inactiva</span>;
  const precio = precioVenta(app);
  if (precio <= 0 || !app.url) return <span className="chip chip--alerta">falta {precio <= 0 ? 'precio' : 'link'}</span>;
  return <span className="chip chip--ok">a la venta</span>;
};

export const ChipSuscripcion = ({ estado }: { estado: EstadoSuscripcion }) => (
  <span className={`chip ${tonoSub[estado]}`}>{ESTADOS_SUSCRIPCION[estado]}</span>
);

export const ChipPago = ({ estado }: { estado: EstadoPago }) => (
  <span className={`chip ${tonoPago[estado]}`}>{ESTADOS_PAGO[estado]}</span>
);

export const ChipLicencia = ({ estado }: { estado: EstadoLicencia }) => (
  <span className={`chip ${estado === 'activa' ? 'chip--ok' : 'chip--error'}`}>{ESTADOS_LICENCIA[estado]}</span>
);

export function Vacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: { href: string; label: string } }) {
  return (
    <div className="vacio">
      <p className="vacio__titulo">{titulo}</p>
      <p>{texto}</p>
      {accion && (
        <Link className="btn btn--negro btn--chico" href={accion.href}>
          {accion.label}
        </Link>
      )}
    </div>
  );
}

/** Barras horizontales en HTML: cada fila muestra su valor, así no depende del color. */
export function BarrasHorizontales({
  filas,
  formato,
}: {
  filas: { label: string; valor: number; detalle?: string; color?: string }[];
  formato: (n: number) => string;
}) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <ul className={styles.barras}>
      {filas.map((f) => (
        <li key={f.label} className={styles.barra}>
          <div className={styles.barraTexto}>
            <span className={styles.barraLabel}>
              {f.color && <span className={styles.swatch} style={{ background: f.color }} aria-hidden="true" />}
              {f.label}
            </span>
            <span className={styles.barraValor}>
              {formato(f.valor)}
              {f.detalle && <span className={styles.periodo}> · {f.detalle}</span>}
            </span>
          </div>
          <div className={styles.barraPista} aria-hidden="true">
            <div
              className={styles.barraRelleno}
              style={{ width: `${(f.valor / max) * 100}%`, background: f.color ?? 'var(--serie-1)' }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
