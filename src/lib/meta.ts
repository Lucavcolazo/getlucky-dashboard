import 'server-only';

export interface MetricasMeta {
  gasto: number;
  impresiones: number;
  clics: number;
  mensajes: number;
  periodo: string;
}

/**
 * Métricas de la cuenta publicitaria de Meta (últimos 30 días) con la API de Marketing.
 * Devuelve null si no hay token configurado o si la API falla.
 */
export async function metricasMeta(): Promise<{ datos: MetricasMeta | null; error?: string }> {
  const token = process.env.META_ACCESS_TOKEN;
  const cuenta = process.env.META_AD_ACCOUNT_ID;
  if (!token || !cuenta) return { datos: null };

  const id = cuenta.startsWith('act_') ? cuenta : `act_${cuenta}`;
  const url = new URL(`https://graph.facebook.com/v21.0/${id}/insights`);
  url.searchParams.set('date_preset', 'last_30d');
  url.searchParams.set('fields', 'spend,impressions,clicks,actions');

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 3600 },
    });
    const json = await res.json();
    if (!res.ok) return { datos: null, error: json?.error?.message ?? `Error ${res.status}` };
    const fila = json.data?.[0];
    if (!fila) return { datos: { gasto: 0, impresiones: 0, clics: 0, mensajes: 0, periodo: 'últimos 30 días' } };
    const mensajes = (fila.actions ?? [])
      .filter((a: { action_type: string }) => a.action_type.includes('messaging_conversation_started'))
      .reduce((t: number, a: { value: string }) => t + Number(a.value), 0);
    return {
      datos: {
        gasto: Number(fila.spend ?? 0),
        impresiones: Number(fila.impressions ?? 0),
        clics: Number(fila.clicks ?? 0),
        mensajes,
        periodo: 'últimos 30 días',
      },
    };
  } catch (e) {
    return { datos: null, error: e instanceof Error ? e.message : 'No se pudo conectar con Meta' };
  }
}
