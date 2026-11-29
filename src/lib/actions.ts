'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { errorSiNoEsAdmin, esMailAdmin, mailAdmin } from './auth';
import { config, isDemo, suscripcionesActivas } from './config';
import { darLicencia, normalizarMail, revocarLicenciaPorId } from './licencias';
import { enviarCompraConfirmada } from './correo';
import { crearCheckout, crearPlan, crearSuscripcion as crearSuscripcionMp } from './mercadopago';
import { precioVenta } from './types';
import { supabaseAdmin } from './supabase/admin';
import { supabaseServer } from './supabase/server';

export interface Resultado {
  error?: string;
  ok?: string;
}

/** Cada acción se protege sola: solo el mail de ADMIN_EMAIL puede escribir. */
async function guardia(): Promise<Resultado | null> {
  const error = await errorSiNoEsAdmin();
  return error ? { error } : null;
}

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
  if (!mailAdmin()) return { error: 'Falta ADMIN_EMAIL en las variables de entorno del panel.' };
  // El panel es solo para un mail. Los compradores tienen usuario en el mismo Supabase,
  // pero acá no entran (mismo mensaje que una contraseña mal, para no dar pistas).
  if (!esMailAdmin(email)) return { error: 'Mail o contraseña incorrectos.' };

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
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  const id = texto(f, 'id');
  const nombre = texto(f, 'nombre');
  const precio = numero(f, 'precio');
  const url = texto(f, 'url');
  const activa = f.get('activa') === 'on';
  if (!nombre) return { error: 'La app necesita un nombre.' };
  if (Number.isNaN(precio) || precio < 0) return { error: 'El precio tiene que ser un número.' };
  if (url && !/^https:\/\/[^\s]+$/.test(url)) return { error: 'El link de la app tiene que empezar con https://' };
  const tipo = suscripcionesActivas && texto(f, 'tipo') === 'mensual' ? 'mensual' : 'unico';
  const mensual = numero(f, 'precio_mensual');
  const precioVenta = tipo === 'mensual' ? mensual : precio;
  if (activa && (!(precioVenta > 0) || !url)) {
    return { error: `Para activarla necesita ${tipo === 'mensual' ? 'precio por mes' : 'precio'} y link de la app.` };
  }

  const slug =
    texto(f, 'slug') ??
    nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { error: 'El identificador solo lleva minúsculas, números y guiones.' };

  const fila: Record<string, unknown> = { nombre, slug, descripcion: texto(f, 'descripcion') ?? '', precio, url, activa };
  if (suscripcionesActivas) {
    fila.tipo = tipo;
    if (!Number.isNaN(mensual)) fila.precio_mensual = mensual;
    fila.mp_plan_id = texto(f, 'mp_plan_id');
  }

  const sb = await supabaseServer();
  const apps = sb.schema('core').from('apps');
  if (id) {
    const { error } = await apps.update(fila).eq('id', id);
    if (error) return { error: error.code === '23505' ? 'Ya existe una app con ese identificador.' : error.message };
    refrescar();
    return { ok: 'Cambios guardados.' };
  }
  const { data, error } = await apps.insert(fila).select('id').single();
  if (error) return { error: error.code === '23505' ? 'Ya existe una app con ese identificador.' : error.message };
  await registrarEvento('app_nueva', `Nueva app: ${nombre}`);
  refrescar();
  redirect(`/apps/${data.id}`);
}

/** Crea el plan de suscripción de la app en Mercado Pago y guarda su id. */
export async function crearPlanMercadoPago(_: Resultado, f: FormData): Promise<Resultado> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  if (!suscripcionesActivas) return { error: 'Las suscripciones están desactivadas (SUSCRIPCIONES_ACTIVAS).' };
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return { error: 'Falta cargar MERCADOPAGO_ACCESS_TOKEN en las variables de entorno.' };
  const id = texto(f, 'id');
  if (!id) return { error: 'Falta la app.' };

  const sb = await supabaseServer();
  const { data: app, error: e1 } = await sb.schema('core').from('apps').select('id, nombre, precio_mensual, moneda, mp_plan_id').eq('id', id).single();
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
    const { error } = await sb.schema('core').from('apps').update({ mp_plan_id: plan.id }).eq('id', id);
    if (error) return { error: `El plan se creó en Mercado Pago (${plan.id}) pero no se pudo guardar: ${error.message}` };
    await registrarEvento('plan_mp', `Plan de Mercado Pago creado para ${app.nombre}`);
    refrescar();
    return { ok: 'Plan creado. Ya podés compartir el link de suscripción.' };
  } catch (e) {
    return { error: `Mercado Pago no aceptó el plan: ${e instanceof Error ? e.message : 'error desconocido'}` };
  }
}

/**
 * Checkout de prueba desde el panel: el mismo que crea /api/checkout para una microapp.
 * Sirve para probar la compra de punta a punta sin tener la app conectada.
 */
export async function crearCheckoutPrueba(_: Resultado & { url?: string }, f: FormData): Promise<Resultado & { url?: string }> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return { error: 'Falta cargar MERCADOPAGO_ACCESS_TOKEN en las variables de entorno.' };
  const email = texto(f, 'email');
  const id = texto(f, 'id');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Poné un mail válido.' };

  const sb = await supabaseServer();
  const { data: app } = await sb.schema('core').from('apps').select('slug, nombre, precio, precio_mensual, tipo, moneda, url').eq('id', id).single();
  if (!app) return { error: 'No encontré esa app.' };
  const precio = precioVenta(app);
  if (!app.url || precio <= 0) return { error: 'Le falta precio o link de la app.' };
  const crear = app.tipo === 'mensual' ? crearSuscripcionMp : crearCheckout;
  try {
    const pref = await crear({
      slug: app.slug,
      nombre: app.nombre,
      precio,
      moneda: app.moneda ?? 'ARS',
      url: app.url,
      email: normalizarMail(email),
    });
    return { ok: 'Checkout creado. Pagalo con otra cuenta de Mercado Pago: no te podés pagar a vos mismo.', url: pref.init_point };
  } catch (e) {
    return { error: `Mercado Pago no aceptó el checkout: ${e instanceof Error ? e.message : 'error desconocido'}` };
  }
}

// ---------------------------------------------------------------------------
// Licencias (con service_role, solo en el servidor y solo después de la guardia)
// ---------------------------------------------------------------------------

/**
 * Dar licencia a mano: pilotos, regalos o pagos por transferencia.
 * Si el mail no tiene usuario, lo crea. Si cobraste por fuera, registra el pago.
 * Si se marca "avisarle", le manda el mail de compra.
 */
export async function darLicenciaManual(_: Resultado, f: FormData): Promise<Resultado> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: 'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.' };

  const email = texto(f, 'email');
  const appId = texto(f, 'app_id');
  const monto = texto(f, 'monto') ? numero(f, 'monto') : 0;
  const avisar = f.get('avisar') === 'on';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Poné un mail válido.' };
  if (!appId) return { error: 'Elegí la app.' };
  if (Number.isNaN(monto) || monto < 0) return { error: 'El monto tiene que ser un número.' };

  const sb = supabaseAdmin();
  const { data: app } = await sb.schema('core').from('apps').select('id, slug, nombre, url, moneda').eq('id', appId).single();
  if (!app) return { error: 'No encontré esa app.' };

  try {
    const mail = normalizarMail(email);
    const { resultado } = await darLicencia(sb, { email: mail, app, pagoId: null });
    if (resultado === 'ya_tenia_otra' || resultado === 'ya_existia') return { error: `${mail} ya tiene ${app.nombre} activa.` };

    if (monto > 0) {
      await sb.from('pagos').insert({
        app_id: app.id,
        email: mail,
        monto,
        moneda: app.moneda ?? 'ARS',
        estado: 'aprobado',
        metodo: texto(f, 'metodo') ?? 'transferencia',
      });
    }
    await sb.from('eventos').insert({
      tipo: 'licencia_manual',
      fuente: 'manual',
      descripcion: `Licencia de ${app.nombre} para ${mail}${resultado === 'reactivada' ? ' (reactivada)' : ''}`,
    });

    let aviso = '';
    if (avisar) {
      try {
        await enviarCompraConfirmada({ email: mail, nombreApp: app.nombre, urlApp: app.url ?? config.landingUrl });
        aviso = ' Le mandé el mail con el acceso.';
      } catch (e) {
        const detalle = e instanceof Error ? e.message : String(e);
        await sb.from('eventos').insert({ tipo: 'mail_error', fuente: 'manual', descripcion: `No pude mandar el mail de compra a ${mail}: ${detalle}` });
        aviso = ` La licencia quedó, pero el mail no salió: ${detalle}.`;
      }
    }
    refrescar();
    return { ok: `Listo: ${mail} tiene ${app.nombre}.${aviso}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'No se pudo dar la licencia.' };
  }
}

/**
 * Borrar una app (por ejemplo, una de prueba). Borra también sus licencias; los pagos
 * quedan registrados pero sin app. Si tiene suscripciones, no deja.
 */
export async function borrarApp(_: Resultado, f: FormData): Promise<Resultado> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: 'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.' };
  const id = texto(f, 'id');
  if (!id) return { error: 'Falta la app.' };

  const sb = supabaseAdmin();
  const { data: app } = await sb.schema('core').from('apps').select('id, slug, nombre').eq('id', id).maybeSingle();
  if (!app) return { error: 'No encontré esa app.' };
  if (texto(f, 'confirmacion') !== app.slug) return { error: `Escribí ${app.slug} para confirmar.` };

  const { count: subs } = await sb.from('suscripciones').select('id', { head: true, count: 'exact' }).eq('app_id', app.id);
  if (subs) return { error: `Tiene ${subs} suscripciones cargadas: no se puede borrar.` };

  const { data: lics, error: e1 } = await sb.schema('core').from('licencias').delete().eq('app', app.slug).select('id');
  if (e1) return { error: `No pude borrar sus licencias: ${e1.message}` };
  const { error } = await sb.schema('core').from('apps').delete().eq('id', app.id);
  if (error) return { error: `No pude borrar la app: ${error.message}` };

  await sb.from('eventos').insert({
    tipo: 'app_borrada',
    fuente: 'manual',
    descripcion: `App borrada: ${app.nombre}${lics?.length ? ` (con ${lics.length} ${lics.length === 1 ? 'licencia' : 'licencias'})` : ''}`,
  });
  refrescar();
  redirect('/apps');
}

/** Revocar licencia (reembolsos). La licencia queda como reembolsada, no se borra. */
export async function revocarLicencia(_: Resultado, f: FormData): Promise<Resultado> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: 'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.' };
  const id = texto(f, 'id');
  if (!id) return { error: 'Falta la licencia.' };

  try {
    const sb = supabaseAdmin();
    const lic = await revocarLicenciaPorId(sb, id);
    if (!lic) return { error: 'No encontré esa licencia.' };
    await sb.from('eventos').insert({
      tipo: 'licencia_revocada',
      fuente: 'manual',
      descripcion: `Licencia de ${lic.app} revocada${texto(f, 'email') ? ` a ${texto(f, 'email')}` : ''}. Si hubo pago, devolvelo desde Mercado Pago.`,
    });
    refrescar();
    return { ok: 'Licencia revocada.' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'No se pudo revocar.' };
  }
}

// ---------------------------------------------------------------------------
// Clientes y suscripciones: apagados con SUSCRIPCIONES_ACTIVAS=false (para más adelante)
// ---------------------------------------------------------------------------

export async function guardarCliente(_: Resultado, f: FormData): Promise<Resultado> {
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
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
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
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
  if (await guardia()) return;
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
  const bloqueo = await guardia();
  if (bloqueo) return bloqueo;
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
