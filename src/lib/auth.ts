import 'server-only';
import { isDemo } from './config';
import { supabaseServer } from './supabase/server';

/** Los mails que pueden entrar al panel: ADMIN_EMAIL, separados por coma (vos y tu socio). */
export const mailsAdmin = () =>
  (process.env.ADMIN_EMAIL ?? '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);

/** ¿Hay al menos un mail de admin configurado? */
export const mailAdmin = () => mailsAdmin()[0] ?? '';

export const esMailAdmin = (email?: string | null) => mailsAdmin().includes((email ?? '').trim().toLowerCase());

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
