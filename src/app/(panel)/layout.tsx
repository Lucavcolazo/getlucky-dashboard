import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { cerrarSesion } from '@/lib/actions';
import { esMailAdmin, mailAdmin } from '@/lib/auth';
import { isDemo, suscripcionesActivas } from '@/lib/config';
import { supabaseServer } from '@/lib/supabase/server';
import styles from './panel.module.css';

// Datos siempre frescos: nunca servir una versión guardada del panel.
export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!isDemo) {
    const sb = await supabaseServer();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) redirect('/login');

    // Solo entra un mail: ADMIN_EMAIL. Los compradores tienen usuario en el mismo
    // Supabase (para las microapps), así que este control es el que los deja afuera.
    // Además el mail tiene que estar en la tabla admins: es lo que usan las reglas de la base.
    let motivo: React.ReactNode = null;
    if (!mailAdmin()) {
      motivo = (
        <>
          Falta la variable <code>ADMIN_EMAIL</code> en el servidor. Cargala con tu mail y volvé a publicar.
        </>
      );
    } else if (!esMailAdmin(user.email)) {
      motivo = 'Este panel es privado.';
    } else {
      const { data: filas, error } = await sb
        .from('admins')
        .select('email')
        // se escapan % y _ para que ilike compare el texto exacto
        .ilike('email', (user.email ?? '').trim().replace(/[%_\\]/g, '\\$&'))
        .limit(1);
      if (error) {
        motivo = (
          <>
            Supabase respondió: <code>{error.message}</code>. Revisá que hayas ejecutado <code>supabase/schema.sql</code> completo en el SQL
            Editor.
          </>
        );
      } else if (!filas?.length) {
        motivo = (
          <>
            Agregá tu mail a la tabla <code>admins</code> en Supabase y volvé a entrar.
          </>
        );
      }
    }

    if (motivo) {
      return (
        <main className={styles.sinAcceso}>
          <p className="etiqueta">// sin acceso</p>
          <h1 className="titulo">Tu cuenta no tiene permiso.</h1>
          <p className="bajada">{motivo}</p>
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
      <Sidebar demo={isDemo} suscripciones={suscripcionesActivas} salir={cerrarSesion} />
      <main className={styles.contenido} id="contenido">
        {children}
      </main>
    </div>
  );
}
