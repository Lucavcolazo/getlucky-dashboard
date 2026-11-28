'use client';

import { useEffect, useRef, useState } from 'react';
import { numero, plata, plataCompacta } from '@/lib/format';
import styles from './Graficos.module.css';

type Formato = 'plata' | 'numero';

const fmt = (f: Formato, n: number) => (f === 'plata' ? plata(n) : numero(n));
const fmtEje = (f: Formato, n: number) =>
  f === 'plata' ? (n >= 10000 ? plataCompacta(n) : plata(n)) : n >= 10000 ? numero(Math.round(n / 1000)) + 'K' : numero(n);

/** Máximo "redondo" y paso de las marcas del eje. */
function escala(max: number, marcas = 4) {
  if (max <= 0) return { tope: marcas, paso: 1 };
  const bruto = max / marcas;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto) ?? 10 * mag;
  return { tope: paso * marcas, paso };
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(640);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho] as const;
}

function TablaVista({ titulo, columnas, filas }: { titulo: string; columnas: string[]; filas: string[][] }) {
  return (
    <details className={styles.tablaVista}>
      <summary>Ver tabla</summary>
      <div className="tabla-wrap">
        <table className="tabla">
          <caption className="sr-only">{titulo}</caption>
          <thead>
            <tr>
              {columnas.map((c, i) => (
                <th key={c} className={i ? 'num' : undefined} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f[0]}>
                {f.map((v, i) => (
                  <td key={i} className={i ? 'num' : undefined}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function SinDatos({ texto }: { texto: string }) {
  return (
    <div className={styles.sinDatos}>
      <svg viewBox="0 0 120 48" aria-hidden="true">
        <path d="M2 44 L30 34 L58 38 L86 18 L118 8" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" />
      </svg>
      <p>{texto}</p>
    </div>
  );
}

const ALTO = 240;
const M = { arriba: 16, derecha: 64, abajo: 28, izquierda: 60 };

// ---------------------------------------------------------------------------
// Línea con área (una serie, en el tiempo)
// ---------------------------------------------------------------------------

export function GraficoLinea({
  titulo,
  puntos,
  formato = 'plata',
  color = 'var(--naranja)',
  vacio = 'Todavía no hay datos para mostrar.',
}: {
  titulo: string;
  puntos: { label: string; valor: number }[];
  formato?: Formato;
  color?: string;
  vacio?: string;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const w = ancho - M.izquierda - M.derecha;
  const h = ALTO - M.arriba - M.abajo;
  const { tope, paso } = escala(Math.max(...puntos.map((p) => p.valor)));
  const x = (i: number) => M.izquierda + (puntos.length > 1 ? (i / (puntos.length - 1)) * w : w / 2);
  const y = (v: number) => M.arriba + h - (v / tope) * h;
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.valor)}`).join(' ');
  const area = `${linea} L${x(puntos.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const ultimo = puntos.length - 1;
  const cadaCuanto = ancho < 520 ? 3 : ancho < 760 ? 2 : 1;

  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * ancho;
    const i = Math.round(((px - M.izquierda) / w) * (puntos.length - 1));
    setHover(Math.max(0, Math.min(ultimo, i)));
  };

  if (puntos.every((p) => !p.valor)) return (
      <div className={styles.grafico} ref={ref}>
        <SinDatos texto={vacio} />
      </div>
    );

  return (
    <div className={styles.grafico} ref={ref}>
      <svg
        viewBox={`0 0 ${ancho} ${ALTO}`}
        width="100%"
        height={ALTO}
        role="img"
        aria-label={`${titulo}. Último valor: ${fmt(formato, puntos[ultimo]?.valor ?? 0)}`}
        onPointerMove={mover}
        onPointerLeave={() => setHover(null)}
      >
        {marcas.map((m) => (
          <g key={m}>
            <line x1={M.izquierda} x2={M.izquierda + w} y1={y(m)} y2={y(m)} className={styles.grilla} />
            <text x={M.izquierda - 10} y={y(m)} className={styles.ejeY}>
              {fmtEje(formato, m)}
            </text>
          </g>
        ))}
        {puntos.map((p, i) =>
          i % cadaCuanto === (ultimo % cadaCuanto) ? (
            <text key={p.label} x={x(i)} y={ALTO - 6} className={styles.ejeX}>
              {p.label}
            </text>
          ) : null,
        )}
        <path d={area} fill={color} opacity={0.1} />
        <path d={linea} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {/* punto y valor final: la etiqueta directa del dato que importa */}
        <circle cx={x(ultimo)} cy={y(puntos[ultimo].valor)} r={5} fill={color} className={styles.punto} />
        <text x={x(ultimo) + 10} y={y(puntos[ultimo].valor)} className={styles.valorFinal}>
          {fmtEje(formato, puntos[ultimo].valor)}
        </text>

        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={M.arriba} y2={M.arriba + h} className={styles.cruz} />
            <circle cx={x(hover)} cy={y(puntos[hover].valor)} r={5} fill={color} className={styles.punto} />
          </g>
        )}
      </svg>

      {hover !== null && (
        <div
          className={styles.tooltip}
          style={{
            left: `${(x(hover) / ancho) * 100}%`,
            transform: `translateX(${hover > ultimo / 2 ? 'calc(-100% - 12px)' : '12px'})`,
          }}
        >
          <span className={styles.tooltipLabel}>{puntos[hover].label}</span>
          <strong>{fmt(formato, puntos[hover].valor)}</strong>
        </div>
      )}

      <TablaVista titulo={titulo} columnas={['Mes', titulo]} filas={puntos.map((p) => [p.label, fmt(formato, p.valor)])} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Columnas agrupadas (una o más series por categoría)
// ---------------------------------------------------------------------------

export function GraficoColumnas({
  titulo,
  categorias,
  series,
  formato = 'numero',
  vacio = 'Todavía no hay datos para mostrar.',
}: {
  titulo: string;
  categorias: string[];
  series: { nombre: string; color: string; valores: number[] }[];
  formato?: Formato;
  vacio?: string;
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const izq = M.izquierda;
  const der = 16;
  const w = ancho - izq - der;
  const h = ALTO - M.arriba - M.abajo;
  const { tope, paso } = escala(Math.max(...series.flatMap((s) => s.valores)));
  const banda = w / categorias.length;
  const grosor = Math.min(24, (banda * 0.7 - 2 * (series.length - 1)) / series.length);
  const grupo = grosor * series.length + 2 * (series.length - 1);
  const y = (v: number) => M.arriba + h - (v / tope) * h;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const cadaCuanto = ancho < 520 ? 3 : ancho < 760 ? 2 : 1;
  const ultimo = categorias.length - 1;

  // barra con punta redondeada (4px) y base recta
  const columna = (cx: number, valor: number) => {
    const alto = Math.max(0, y(0) - y(valor));
    const r = Math.min(4, alto, grosor / 2);
    const x0 = cx;
    const x1 = cx + grosor;
    const yb = y(0);
    const yt = yb - alto;
    return `M${x0},${yb} V${yt + r} Q${x0},${yt} ${x0 + r},${yt} H${x1 - r} Q${x1},${yt} ${x1},${yt + r} V${yb} Z`;
  };

  if (series.every((s) => s.valores.every((v) => !v))) return (
      <div className={styles.grafico} ref={ref}>
        <SinDatos texto={vacio} />
      </div>
    );

  return (
    <div className={styles.grafico} ref={ref}>
      {series.length > 1 && (
        <ul className={styles.leyenda}>
          {series.map((s) => (
            <li key={s.nombre}>
              <span className={styles.leyendaSwatch} style={{ background: s.color }} aria-hidden="true" />
              {s.nombre}
            </li>
          ))}
        </ul>
      )}
      <svg
        viewBox={`0 0 ${ancho} ${ALTO}`}
        width="100%"
        height={ALTO}
        role="img"
        aria-label={titulo}
        onPointerLeave={() => setHover(null)}
      >
        {marcas.map((m) => (
          <g key={m}>
            <line x1={izq} x2={izq + w} y1={y(m)} y2={y(m)} className={styles.grilla} />
            <text x={izq - 10} y={y(m)} className={styles.ejeY}>
              {fmtEje(formato, m)}
            </text>
          </g>
        ))}
        {categorias.map((c, i) => {
          const x0 = izq + i * banda + (banda - grupo) / 2;
          return (
            <g key={c} onPointerEnter={() => setHover(i)}>
              {/* zona de hover más grande que la barra */}
              <rect x={izq + i * banda} y={M.arriba} width={banda} height={h} fill="transparent" />
              {hover === i && <rect x={izq + i * banda + 2} y={M.arriba} width={banda - 4} height={h} className={styles.bandaHover} />}
              {series.map((s, j) => (
                <path key={s.nombre} d={columna(x0 + j * (grosor + 2), s.valores[i])} fill={s.color} />
              ))}
              {i % cadaCuanto === ultimo % cadaCuanto && (
                <text x={izq + i * banda + banda / 2} y={ALTO - 6} className={styles.ejeX}>
                  {c}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {hover !== null && (
        <div
          className={styles.tooltip}
          style={{
            left: `${((izq + hover * banda + banda / 2) / ancho) * 100}%`,
            transform: `translateX(${hover > ultimo / 2 ? 'calc(-100% - 16px)' : '16px'})`,
          }}
        >
          <span className={styles.tooltipLabel}>{categorias[hover]}</span>
          {series.map((s) => (
            <span key={s.nombre} className={styles.tooltipFila}>
              <span className={styles.leyendaSwatch} style={{ background: s.color }} aria-hidden="true" />
              {s.nombre} <strong>{fmt(formato, s.valores[hover])}</strong>
            </span>
          ))}
        </div>
      )}

      <TablaVista
        titulo={titulo}
        columnas={['Mes', ...series.map((s) => s.nombre)]}
        filas={categorias.map((c, i) => [c, ...series.map((s) => fmt(formato, s.valores[i]))])}
      />
    </div>
  );
}
