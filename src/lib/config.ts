// Qué está configurado. Las claves nunca salen del servidor: acá solo se mira si existen.
export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  // a dónde vuelve el comprador después de pagar, si la app no tiene link propio
  landingUrl: process.env.NEXT_PUBLIC_LANDING_URL ?? 'https://getlucky-landing.netlify.app',
};

export const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);

/**
 * Apps por suscripción: el código está, pero apagado. Las microapps se venden con
 * pago único. Para volver a prenderlo: SUSCRIPCIONES_ACTIVAS=true.
 */
export const suscripcionesActivas = process.env.SUSCRIPCIONES_ACTIVAS === 'true';

/** Sin Supabase el panel muestra datos de ejemplo y no guarda cambios. */
export const isDemo = !hasSupabase;

export function estadoConexiones() {
  return {
    supabase: hasSupabase,
    supabaseServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    mercadopago: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN),
    mercadopagoSecret: Boolean(process.env.MERCADOPAGO_WEBHOOK_SECRET),
    adminEmail: Boolean(process.env.ADMIN_EMAIL?.trim()),
    smtp: Boolean(process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.BREVO_API_KEY)),
    meta: Boolean(process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID),
  };
}
