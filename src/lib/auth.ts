import 'server-only';
import { isDemo } from './config';
import { supabaseServer } from './supabase/server';

/** El único mail que puede entrar al panel (variable ADMIN_EMAIL). */
export const mailAdmin = () => (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();

export const esMailAdmin = (email?: string | null) => Boolean(mailAdmin()) && (email ?? '').trim().toLowerCase() === mailAdmin();

/**
 * Para las acciones del servidor: devuelve un error si quien llama no es el admin.
 * Las acciones son pedidos POST que no pasan por el layout, así que cada una se
 * protege sola. Es obligatorio antes de usar la service role.
 */
export async function errorSiNoEsAdmin(): Promise<string | null> {
  if (isDemo) return 'Modo demo: conectá Supabase para guardar cambios.';
  if (!mailAdmin()) return 'Falta ADMIN_EMAIL en las variables de entorno.';
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user || !esMailAdmin(user.email)) return 'Tu cuenta no tiene permiso para hacer esto.';
  return null;
}
