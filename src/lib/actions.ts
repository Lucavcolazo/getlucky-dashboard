'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { config, isDemo } from './config';
import { crearPlan } from './mercadopago';
import { supabaseServer } from './supabase/server';

export interface Resultado {
  error?: string;
  ok?: string;
}

const DEMO: Resultado = { error: 'Modo demo: conectá Supabase para guardar cambios.' };

const texto = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? '').trim();
  return v === '' ? null : v;
};

const numero = (f: FormData, k: string) => {
  const v = Number(String(f.get(k) ?? '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : NaN;
};

async function registrarEvento(tipo: string, descripcion: string) {
  const sb = await supabaseServer();
  await sb.from('eventos').insert({ tipo, fuente: 'manual', descripcion });
}

function refrescar() {
  revalidatePath('/', 'layout');
}

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------

export async function iniciarSesion(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) redirect('/');
  const email = texto(f, 'email');
  const password = texto(f, 'password');
  if (!email || !password) return { error: 'Completá el mail y la contraseña.' };

  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: 'Mail o contraseña incorrectos.' };
  redirect('/');
}

export async function cerrarSesion() {
  if (!isDemo) {
    const sb = await supabaseServer();
    await sb.auth.signOut();
  }
  redirect('/login');
}

// ---------------------------------------------------------------------------
// Apps
// ---------------------------------------------------------------------------

export async function guardarApp(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) return DEMO;
  const id = texto(f, 'id');
  const nombre = texto(f, 'nombre');
  const precio = numero(f, 'precio_mensual');
  if (!nombre) return { error: 'La app necesita un nombre.' };
  if (Number.isNaN(precio) || precio < 0) return { error: 'El precio tiene que ser un número.' };

  const fila = {
    nombre,
    slug:
      texto(f, 'slug') ??
      nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    descripcion: texto(f, 'descripcion') ?? '',
    precio_mensual: precio,
    estado: texto(f, 'estado') ?? 'borrador',
    url: texto(f, 'url'),
    mp_plan_id: texto(f, 'mp_plan_id'),
  };

  const sb = await supabaseServer();
  if (id) {
    const { error } = await sb.from('apps').update(fila).eq('id', id);
    if (error) return { error: error.message };
    refrescar();
    return { ok: 'Cambios guardados.' };
  }
  const { data, error } = await sb.from('apps').insert(fila).select('id').single();
  if (error) return { error: error.code === '23505' ? 'Ya existe una app con ese identificador.' : error.message };
  await registrarEvento('app_nueva', `Nueva app: ${nombre}`);
  refrescar();
  redirect(`/apps/${data.id}`);
}

/** Crea el plan de suscripción de la app en Mercado Pago y guarda su id. */
export async function crearPlanMercadoPago(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) return DEMO;
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return { error: 'Falta cargar MERCADOPAGO_ACCESS_TOKEN en las variables de entorno.' };
  const id = texto(f, 'id');
  if (!id) return { error: 'Falta la app.' };

  const sb = await supabaseServer();
  const { data: app, error: e1 } = await sb.from('apps').select('id, nombre, precio_mensual, moneda, mp_plan_id').eq('id', id).single();
  if (e1 || !app) return { error: 'No encontré esa app.' };
  if (app.mp_plan_id) return { error: 'Esta app ya tiene un plan de Mercado Pago.' };
  if (Number(app.precio_mensual) <= 0) return { error: 'Poné un precio mayor a cero antes de crear el plan.' };

  try {
    const plan = await crearPlan({
      nombre: app.nombre,
      precio: Number(app.precio_mensual),
      moneda: app.moneda ?? 'ARS',
      backUrl: config.landingUrl,
    });
    const { error } = await sb.from('apps').update({ mp_plan_id: plan.id }).eq('id', id);
    if (error) return { error: `El plan se creó en Mercado Pago (${plan.id}) pero no se pudo guardar: ${error.message}` };
    await registrarEvento('plan_mp', `Plan de Mercado Pago creado para ${app.nombre}`);
    refrescar();
    return { ok: 'Plan creado. Ya podés compartir el link de suscripción.' };
  } catch (e) {
    return { error: `Mercado Pago no aceptó el plan: ${e instanceof Error ? e.message : 'error desconocido'}` };
  }
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export async function guardarCliente(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) return DEMO;
  const id = texto(f, 'id');
  const nombre = texto(f, 'nombre');
  if (!nombre) return { error: 'El cliente necesita un nombre.' };

  const fila = {
    nombre,
    negocio: texto(f, 'negocio'),
    email: texto(f, 'email'),
    telefono: texto(f, 'telefono'),
    instagram: texto(f, 'instagram'),
    origen: texto(f, 'origen') ?? 'organico',
    notas: texto(f, 'notas'),
  };

  const sb = await supabaseServer();
  if (id) {
    const { error } = await sb.from('clientes').update(fila).eq('id', id);
    if (error) return { error: error.message };
    refrescar();
    return { ok: 'Cambios guardados.' };
  }
  const { data, error } = await sb.from('clientes').insert(fila).select('id').single();
  if (error) return { error: error.code === '23505' ? 'Ya hay un cliente con ese mail.' : error.message };
  await registrarEvento('cliente_nuevo', `${nombre} se sumó como cliente`);
  refrescar();
  redirect(`/clientes/${data.id}`);
}

// ---------------------------------------------------------------------------
// Suscripciones
// ---------------------------------------------------------------------------

export async function crearSuscripcion(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) return DEMO;
  const cliente_id = texto(f, 'cliente_id');
  const app_id = texto(f, 'app_id');
  const precio = numero(f, 'precio_mensual');
  if (!cliente_id || !app_id) return { error: 'Elegí una app.' };
  if (Number.isNaN(precio)) return { error: 'El precio tiene que ser un número.' };

  const sb = await supabaseServer();
  const { error } = await sb.from('suscripciones').insert({
    cliente_id,
    app_id,
    precio_mensual: precio,
    inicio: texto(f, 'inicio') ?? new Date().toISOString().slice(0, 10),
    estado: 'activa',
  });
  if (error) return { error: error.message };
  await registrarEvento('suscripcion_alta', `Nueva suscripción cargada a mano`);
  refrescar();
  return { ok: 'Suscripción creada.' };
}

export async function cambiarEstadoSuscripcion(f: FormData) {
  if (isDemo) return;
  const id = texto(f, 'id');
  const estado = texto(f, 'estado');
  if (!id || !estado) return;
  const sb = await supabaseServer();
  await sb
    .from('suscripciones')
    .update({ estado, fin: estado === 'cancelada' ? new Date().toISOString().slice(0, 10) : null })
    .eq('id', id);
  await registrarEvento(`suscripcion_${estado}`, `Suscripción marcada como ${estado}`);
  refrescar();
}

// ---------------------------------------------------------------------------
// Pagos
// ---------------------------------------------------------------------------

export async function registrarPago(_: Resultado, f: FormData): Promise<Resultado> {
  if (isDemo) return DEMO;
  const suscripcion_id = texto(f, 'suscripcion_id');
  const monto = numero(f, 'monto');
  if (!suscripcion_id) return { error: 'Elegí la suscripción que se está pagando.' };
  if (Number.isNaN(monto) || monto <= 0) return { error: 'El monto tiene que ser mayor a cero.' };

  const sb = await supabaseServer();
  const { data: sub, error: e1 } = await sb.from('suscripciones').select('cliente_id, app_id').eq('id', suscripcion_id).single();
  if (e1 || !sub) return { error: 'No encontré esa suscripción.' };

  const fechaPago = texto(f, 'pagado_at');
  const { error } = await sb.from('pagos').insert({
    suscripcion_id,
    cliente_id: sub.cliente_id,
    app_id: sub.app_id,
    monto,
    metodo: texto(f, 'metodo') ?? 'transferencia',
    estado: 'aprobado',
    pagado_at: fechaPago ? new Date(`${fechaPago}T12:00:00`).toISOString() : new Date().toISOString(),
  });
  if (error) return { error: error.message };
  await registrarEvento('pago_manual', `Pago registrado a mano`);
  refrescar();
  return { ok: 'Pago registrado.' };
}
