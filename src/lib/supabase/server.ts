import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { config } from '../config';

/** Cliente con la sesión del usuario (respeta las reglas de seguridad por filas). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(config.supabaseUrl, config.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (lista) => {
        try {
          for (const c of lista) store.set(c.name, c.value, c.options);
        } catch {
          // En un Server Component no se pueden escribir cookies; lo resuelve proxy.ts.
        }
      },
    },
  });
}
