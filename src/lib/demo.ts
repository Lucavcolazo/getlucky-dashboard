// Datos de ejemplo para el "modo demo" (sin Supabase configurado).
// Se generan siempre iguales (semilla fija) y relativos a la fecha de hoy.
import type { App, Datos, Evento, Licencia, Pago } from './types';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const NOMBRES = [
  'Lucía Fernández', 'Martín Gómez', 'Sofía Rodríguez', 'Tomás López', 'Valentina Díaz', 'Joaquín Pérez',
  'Camila Romero', 'Facundo Sosa', 'Julieta Álvarez', 'Nicolás Torres', 'Agustina Ruiz', 'Matías Flores',
  'Florencia Benítez', 'Ignacio Acosta', 'Micaela Medina', 'Santiago Herrera', 'Carla Suárez', 'Federico Castro',
  'Rocío Molina', 'Lautaro Ortiz', 'Antonella Silva', 'Gonzalo Núñez', 'Milagros Rojas', 'Bruno Giménez',
  'Paula Vega', 'Emiliano Ríos', 'Belén Cabrera', 'Ramiro Peralta', 'Daniela Luna', 'Franco Moreno',
  'Victoria Ramos', 'Leandro Ojeda', 'Abril Correa', 'Maximiliano Ledesma', 'Pilar Quiroga', 'Hernán Godoy',
  'Celeste Arias', 'Damián Vera', 'Natalia Paz', 'Esteban Figueroa', 'Josefina Bravo', 'Germán Villalba',
];

const iso = (d: Date) => d.toISOString();

const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Ventas de pago único de ejemplo: unas 70 en 10 meses, creciendo hacia hoy. */
export function datosDemo(): Datos {
  const r = rng(20261128);
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 9, 1);
  const dias = Math.floor((hoy.getTime() - desde.getTime()) / 86400000);

  const apps: App[] = [
    { slug: 'presupuestos', nombre: 'Presupuestos', descripcion: 'Presupuestos prolijos en un minuto, listos para mandar.', precio: 14900, estado: 'disponible' },
    { slug: 'costeo', nombre: 'Costeo', descripcion: 'Cuánto te cuesta cada producto y a cuánto venderlo.', precio: 19900, estado: 'disponible' },
    { slug: 'agenda', nombre: 'Agenda', descripcion: 'Tus trabajos de la semana, ordenados.', precio: 12900, estado: 'disponible' },
    { slug: 'caja', nombre: 'Caja', descripcion: 'Cuánto vendiste y cuánto ganaste, al día.', precio: 9900, estado: 'proximamente' },
  ].map((a, i) => ({
    ...a,
    id: `app-${i + 1}`,
    tipo: 'unico',
    precio_mensual: 0,
    moneda: 'ARS',
    url: null,
    mp_preference_id: a.estado === 'disponible' ? `pref-${i + 1}` : null,
    mp_link_pago: a.estado === 'disponible' ? `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=demo-${i + 1}` : null,
    mp_plan_id: null,
    created_at: iso(new Date(desde.getTime() + i * 20 * 86400000)),
  })) as App[];

  const disponibles = apps.filter((a) => a.estado === 'disponible');
  const pagos: Pago[] = [];
  const licencias: Licencia[] = [];
  const eventos: Evento[] = [];

  NOMBRES.forEach((nombre, i) => {
    const email = `${sinTildes(nombre.split(' ')[0])}.${sinTildes(nombre.split(' ')[1])}@ejemplo.com`;
    const userId = `usr-${i + 1}`;
    // 1 o 2 apps por comprador
    const elegidas = [...disponibles].sort(() => r() - 0.5).slice(0, r() < 0.3 ? 2 : 1);
    elegidas.forEach((app, j) => {
      // más ventas en los últimos meses (crecimiento)
      const cuando = new Date(desde.getTime() + Math.floor(Math.pow(r(), 0.55) * dias) * 86400000 + Math.floor(r() * 86400000));
      if (cuando > hoy) return;
      const manual = r() < 0.08; // piloto o regalo: licencia sin pago
      const reembolsada = !manual && r() < 0.05;
      const pagoId = manual ? null : String(1300000000 + i * 10 + j);

      if (pagoId) {
        pagos.push({
          id: `pago-${i}-${j}`,
          suscripcion_id: null,
          cliente_id: null,
          app_id: app.id,
          monto: app.precio,
          moneda: 'ARS',
          estado: reembolsada ? 'reembolsado' : 'aprobado',
          metodo: 'mercadopago',
          email,
          mp_payment_id: pagoId,
          pagado_at: iso(cuando),
          created_at: iso(cuando),
        });
      }
      licencias.push({
        id: `lic-${i}-${j}`,
        user_id: userId,
        email,
        app: app.slug,
        comprada_el: iso(cuando),
        pago_id: pagoId,
        estado: reembolsada ? 'reembolsada' : 'activa',
      });
      eventos.push({
        id: `ev-l-${i}-${j}`,
        tipo: manual ? 'licencia_manual' : 'pago_aprobado',
        fuente: manual ? 'manual' : 'mercadopago',
        descripcion: manual ? `Licencia de ${app.nombre} para ${email} (dada a mano)` : `${email} compró ${app.nombre}`,
        created_at: iso(cuando),
      });
    });
  });

  // un par de pagos pendientes y uno rechazado, para ver los estados
  disponibles.slice(0, 3).forEach((app, k) => {
    const cuando = new Date(hoy.getTime() - (k + 1) * 3 * 86400000);
    pagos.push({
      id: `pago-x-${k}`,
      suscripcion_id: null,
      cliente_id: null,
      app_id: app.id,
      monto: app.precio,
      moneda: 'ARS',
      estado: k === 2 ? 'rechazado' : 'pendiente',
      metodo: 'mercadopago',
      email: `comprador${k}@ejemplo.com`,
      mp_payment_id: String(1400000000 + k),
      pagado_at: iso(cuando),
      created_at: iso(cuando),
    });
  });

  eventos.sort((a, b) => b.created_at.localeCompare(a.created_at));
  pagos.sort((a, b) => b.pagado_at.localeCompare(a.pagado_at));
  licencias.sort((a, b) => b.comprada_el.localeCompare(a.comprada_el));

  return { apps, clientes: [], suscripciones: [], pagos, licencias, eventos };
}

/** Métricas de Meta Ads de ejemplo (últimos 30 días). */
export const metaDemo = {
  gasto: 186400,
  impresiones: 214300,
  clics: 3870,
  mensajes: 142,
  periodo: 'últimos 30 días',
};
