import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { cerrarSesion } from '@/lib/actions';
import { isDemo } from '@/lib/config';
import { supabaseServer } from '@/lib/supabase/server';
import styles from './panel.module.css';

// Datos siempre frescos: nunca servir una versión guardada del panel.
export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  let email: string | null = null;

  if (!isDemo) {
    const sb = await supabaseServer();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) redirect('/login');
    email = user.email ?? null;

    // Solo entran los mails cargados en la tabla admins. Se busca solo el mail propio
    // (sin importar mayúsculas), así no falla si hay varios admins cargados.
    const { data: filas, error } = await sb
      .from('admins')
      .select('email')
      // se escapan % y _ para que ilike compare el texto exacto
      .ilike('email', (email ?? '').trim().replace(/[%_\\]/g, '\\$&'))
      .limit(1);
    if (error || !filas?.length) {
      return (
        <main className={styles.sinAcceso}>
          <p className="etiqueta">// sin acceso</p>
          <h1 className="titulo">{error ? 'No pude verificar tu acceso.' : 'Tu cuenta no tiene permiso.'}</h1>
          {error ? (
            <p className="bajada">
              Supabase respondió: <code>{error.message}</code>. Revisá que hayas ejecutado <code>supabase/schema.sql</code> completo en el SQL
              Editor.
            </p>
          ) : (
            <p className="bajada">
              Agregá <strong>{email}</strong> a la tabla <code>admins</code> en Supabase y volvé a entrar.
            </p>
          )}
          <form action={cerrarSesion}>
            <button className="btn btn--negro" type="submit">
              Cerrar sesión
            </button>
          </form>
        </main>
      );
    }
  }

  return (
    <div className={styles.panel}>
      <Sidebar email={email} demo={isDemo} salir={cerrarSesion} />
      <main className={styles.contenido} id="contenido">
        {children}
      </main>
    </div>
  );
}
