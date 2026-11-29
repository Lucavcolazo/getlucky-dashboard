import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

// Alta y baja de licencias (core.licencias). Lo usan el webhook de Mercado Pago y las
// acciones "Dar licencia" y "Revocar licencia". Siempre con el cliente service_role,
// que solo existe en el servidor.

const licencias = (sb: SupabaseClient) => sb.schema('core').from('licencias');

export const normalizarMail = (email: string) => email.trim().toLowerCase();

export interface AppLicencia {
  slug: string;
  nombre: string;
  url: string | null;
}

/**
 * Busca el usuario de Auth por mail. Si no existe, lo crea con el mail ya confirmado
 * (sin mandarle nada: el mail de compra lo manda el panel). Si ya existe porque compró
 * otra app antes, lo reutiliza.
 */
async function usuarioOCrear(sb: SupabaseClient, email: string) {
  const buscar = async () => {
    const { data, error } = await sb.schema('core').rpc('usuario_por_email', { p_email: email });
    if (error) throw new Error(`No pude buscar el usuario ${email}: ${error.message}`);
    return (data as string | null) ?? null;
  };

  const existente = await buscar();
  if (existente) return { userId: existente, creado: false };

  const { data, error } = await sb.auth.admin.createUser({ email, email_confirm: true });
  if (error) {
    // Dos notificaciones al mismo tiempo: la otra ya lo creó.
    if (error.code === 'email_exists' || error.status === 422) {
      const otra = await buscar();
      if (otra) return { userId: otra, creado: false };
    }
    throw new Error(`No pude crear el usuario ${email}: ${error.message}`);
  }
  return { userId: data.user.id, creado: true };
}

export type ResultadoLicencia = 'creada' | 'reactivada' | 'ya_existia' | 'ya_tenia_otra';

/**
 * Da una licencia de `app` a `email`. Idempotente:
 * - si ya hay una licencia con ese `pagoId`, no hace nada (el mismo pago llegó dos veces);
 * - si el usuario ya existe (compró otra app), lo reutiliza;
 * - si ya tenía la app activa, no duplica (avisa: pagó dos veces la misma app);
 * - si la tenía reembolsada, la reactiva.
 * `pagoId` es el id del pago de Mercado Pago, o null si la diste a mano.
 */
export async function darLicencia(
  sb: SupabaseClient,
  { email, app, pagoId }: { email: string; app: AppLicencia; pagoId: string | null },
): Promise<{ resultado: ResultadoLicencia; usuarioNuevo: boolean }> {
  const mail = normalizarMail(email);

  if (pagoId) {
    const { data, error } = await licencias(sb).select('id').eq('pago_id', pagoId).maybeSingle();
    if (error) throw new Error(`No pude leer las licencias: ${error.message}`);
    if (data) return { resultado: 'ya_existia', usuarioNuevo: false };
  }

  const { userId, creado: usuarioNuevo } = await usuarioOCrear(sb, mail);

  const { data: previa, error: e1 } = await licencias(sb)
    .select('id, estado, pago_id')
    .eq('user_id', userId)
    .eq('app', app.slug)
    .maybeSingle();
  if (e1) throw new Error(`No pude leer las licencias: ${e1.message}`);

  if (previa?.estado === 'activa') return { resultado: 'ya_tenia_otra', usuarioNuevo };

  if (previa) {
    const { error } = await licencias(sb)
      .update({ estado: 'activa', pago_id: pagoId, comprada_el: new Date().toISOString() })
      .eq('id', previa.id);
    if (error) throw new Error(`No pude reactivar la licencia: ${error.message}`);
    return { resultado: 'reactivada', usuarioNuevo };
  }

  const { error } = await licencias(sb).insert({ user_id: userId, app: app.slug, pago_id: pagoId, estado: 'activa' });
  if (error) {
    // Choque con el índice único de pago_id o con (user_id, app): otra notificación ganó la carrera.
    if (error.code === '23505') return { resultado: 'ya_existia', usuarioNuevo };
    throw new Error(`No pude crear la licencia: ${error.message}`);
  }
  return { resultado: 'creada', usuarioNuevo };
}

/** pago_id de la licencia que nace de una suscripción mensual de Mercado Pago. */
export const refSuscripcion = (preapprovalId: string) => `suscripcion:${preapprovalId}`;

export type ResultadoSuscripcion = ResultadoLicencia | 'cortada' | 'sin_cambios';

/**
 * Pone la licencia de una suscripción mensual al día con su estado en Mercado Pago.
 * - Al día (`activa`): la crea, o la reactiva si estaba vencida. Usa el mismo usuario
 *   de Auth que cualquier compra (si no existe, lo crea).
 * - Pausada o cancelada: la pasa a 'vencida'. La app deja de dejar entrar; los datos quedan.
 * Idempotente: Mercado Pago avisa varias veces el mismo cambio.
 */
export async function sincronizarSuscripcion(
  sb: SupabaseClient,
  { email, app, preapprovalId, alDia }: { email: string; app: AppLicencia; preapprovalId: string; alDia: boolean },
): Promise<{ resultado: ResultadoSuscripcion; usuarioNuevo: boolean }> {
  const ref = refSuscripcion(preapprovalId);
  const { data: previa, error } = await licencias(sb).select('id, estado').eq('pago_id', ref).maybeSingle();
  if (error) throw new Error(`No pude leer las licencias: ${error.message}`);

  if (!alDia) {
    if (previa?.estado !== 'activa') return { resultado: 'sin_cambios', usuarioNuevo: false };
    const { error: e } = await licencias(sb).update({ estado: 'vencida' }).eq('id', previa.id);
    if (e) throw new Error(`No pude cortar la licencia: ${e.message}`);
    return { resultado: 'cortada', usuarioNuevo: false };
  }

  if (previa) {
    if (previa.estado === 'activa') return { resultado: 'ya_existia', usuarioNuevo: false };
    const { error: e } = await licencias(sb).update({ estado: 'activa' }).eq('id', previa.id);
    if (e) throw new Error(`No pude reactivar la licencia: ${e.message}`);
    return { resultado: 'reactivada', usuarioNuevo: false };
  }
  // Primera vez (o una suscripción nueva de alguien que ya tuvo otra): darLicencia crea el
  // usuario si hace falta y reactiva la licencia vieja de esa app, ahora con este pago_id.
  return darLicencia(sb, { email, app, pagoId: ref });
}

/** Marca como reembolsada la licencia de un pago (cuando Mercado Pago avisa un reembolso). */
export async function reembolsarPorPago(sb: SupabaseClient, pagoId: string) {
  const { data, error } = await licencias(sb)
    .update({ estado: 'reembolsada' })
    .eq('pago_id', pagoId)
    .eq('estado', 'activa')
    .select('id');
  if (error) throw new Error(`No pude revocar la licencia: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Revoca una licencia por id (botón "Revocar licencia"). */
export async function revocarLicenciaPorId(sb: SupabaseClient, id: string) {
  const { data, error } = await licencias(sb).update({ estado: 'reembolsada' }).eq('id', id).select('app').maybeSingle();
  if (error) throw new Error(`No pude revocar la licencia: ${error.message}`);
  return data as { app: string } | null;
}

/**
 * ¿El servidor puede escribir en core.licencias? Falla si no se corrió la migración 002
 * o si el schema core no está expuesto en Settings > API.
 */
export async function chequearLicencias(sb: SupabaseClient): Promise<{ ok: true } | { ok: false; motivo: string }> {
  const { error } = await licencias(sb).select('id', { head: true, count: 'exact' }).limit(1);
  if (!error) return { ok: true };
  if (/schema must be one of|Invalid schema/i.test(error.message)) {
    return { ok: false, motivo: 'el schema core no está expuesto: agregalo en Supabase > Settings > API > Exposed schemas' };
  }
  if (/does not exist|schema cache/i.test(error.message)) {
    return { ok: false, motivo: 'falta la tabla: ejecutá supabase/migrations/002_pago_unico.sql' };
  }
  return { ok: false, motivo: error.message };
}
