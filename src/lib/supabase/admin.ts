import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { config } from '../config';

/** Cliente con service role: solo para el webhook. Saltea las reglas de seguridad. */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config.supabaseUrl || !key) throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY');
  return createClient(config.supabaseUrl, key, { auth: { persistSession: false } });
}
