import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="pagina" style={{ minHeight: '100svh', justifyContent: 'center' }}>
      <p className="etiqueta">// 404</p>
      <h1 className="titulo">Acá no hay suerte.</h1>
      <p className="bajada">Esa página no existe o se borró.</p>
      <div>
        <Link href="/" className="btn btn--negro">
          Volver al resumen
        </Link>
      </div>
    </main>
  );
}
