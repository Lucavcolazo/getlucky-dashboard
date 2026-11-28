'use client';

import { useState } from 'react';

export function Copiar({ texto }: { texto: string }) {
  const [listo, setListo] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--borde btn--chico"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setListo(true);
        setTimeout(() => setListo(false), 1800);
      }}
    >
      <span aria-live="polite">{listo ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}
