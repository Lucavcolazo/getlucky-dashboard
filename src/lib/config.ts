// Qué está configurado. Las claves nunca salen del servidor: acá solo se mira si existen.
export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  // a dónde vuelve el cliente después de suscribirse en Mercado Pago
  landingUrl: process.env.NEXT_PUBLIC_LANDING_URL ?? 'https://getlucky-landing.netlify.app',
};

export const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);

/** Sin Supabase el panel muestra datos de ejemplo y no guarda cambios. */
export const isDemo = !hasSupabase;

export function estadoConexiones() {
  return {
    supabase: hasSupabase,
    supabaseServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    mercadopago: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN),
    mercadopagoSecret: Boolean(process.env.MERCADOPAGO_WEBHOOK_SECRET),
    meta: Boolean(process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID),
  };
}
