// Lo que se ve mientras llega la página: la misma estructura, sin datos.
// Next la muestra al instante al tocar un link del menú (la deja precargada).
export default function Cargando() {
  return (
    <div className="pagina" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="pagina__head">
        <div style={{ display: 'grid', gap: '0.6rem' }}>
          <span className="esqueleto" style={{ width: '16rem', height: '2rem' }} />
          <span className="esqueleto" style={{ width: '22rem', maxWidth: '70vw', height: '0.95rem' }} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <span className="esqueleto" style={{ width: '7rem', height: '2.5rem' }} />
          <span className="esqueleto" style={{ width: '7rem', height: '2.5rem' }} />
        </div>
      </div>
      <div className="bloque esqueleto-franja">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <span className="esqueleto" style={{ width: '45%', height: '0.8rem' }} />
            <span className="esqueleto" style={{ width: '60%', height: '1.6rem' }} />
          </div>
        ))}
      </div>
      <div className="esqueleto-grilla">
        <div className="bloque" style={{ display: 'grid', gap: '1rem' }}>
          <span className="esqueleto" style={{ width: '6rem', height: '1rem' }} />
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="esqueleto" style={{ height: '2.6rem' }} />
          ))}
        </div>
        <div className="bloque" style={{ display: 'grid', gap: '0.85rem' }}>
          <span className="esqueleto" style={{ width: '7rem', height: '1rem' }} />
          {[0, 1, 2].map((i) => (
            <span key={i} className="esqueleto" style={{ height: '1.1rem' }} />
          ))}
        </div>
      </div>
    </div>
  );
}
