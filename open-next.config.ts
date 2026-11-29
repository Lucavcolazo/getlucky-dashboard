// Adaptador de Next para Cloudflare Workers (OpenNext).
// Sin caché incremental: las páginas del panel son dinámicas (leen Supabase en cada pedido).
import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig({});
