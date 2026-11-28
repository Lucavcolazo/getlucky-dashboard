// Datos de ejemplo para el "modo demo" (sin Supabase configurado).
// Se generan siempre iguales (semilla fija) y relativos a la fecha de hoy.
import type { App, Cliente, Datos, Evento, Origen, Pago, Suscripcion } from './types';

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

const NEGOCIOS = [
  'Peluquería', 'Barbería', 'Kiosco', 'Almacén', 'Verdulería', 'Estética', 'Consultorio', 'Taller mecánico',
  'Pastelería', 'Gimnasio', 'Ferretería', 'Librería', 'Pet shop', 'Panadería', 'Óptica', 'Lavadero',
];

const ORIGENES: Origen[] = ['meta_ads', 'meta_ads', 'meta_ads', 'instagram', 'instagram', 'referido', 'organico', 'otro'];

const iso = (d: Date) => d.toISOString();
const dia = (d: Date) => d.toISOString().slice(0, 10);

export function datosDemo(): Datos {
  const r = rng(20261128);
  const hoy = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 9, 1);

  const apps: App[] = [
    { slug: 'turnero', nombre: 'Turnero', descripcion: 'Turnos online con recordatorio automático.', precio_mensual: 9900, estado: 'disponible' },
    { slug: 'stock', nombre: 'Stock', descripcion: 'Mercadería al día y aviso antes de que se acabe.', precio_mensual: 12900, estado: 'disponible' },
    { slug: 'pedidos', nombre: 'Pedidos', descripcion: 'Todos los pedidos en un solo lugar.', precio_mensual: 11900, estado: 'disponible' },
    { slug: 'caja', nombre: 'Caja', descripcion: 'Cuánto vendiste y cuánto ganaste, al día.', precio_mensual: 8900, estado: 'proximamente' },
  ].map((a, i) => ({
    ...a,
    id: `app-${i + 1}`,
    moneda: 'ARS',
    url: null,
    mp_plan_id: null,
    created_at: iso(new Date(desde.getTime() + i * 20 * 86400000)),
  })) as App[];

  const disponibles = apps.filter((a) => a.estado === 'disponible');
  const clientes: Cliente[] = [];
  const suscripciones: Suscripcion[] = [];
  const pagos: Pago[] = [];
  const eventos: Evento[] = [];

  const dias = Math.floor((hoy.getTime() - desde.getTime()) / 86400000);

  NOMBRES.forEach((nombre, i) => {
    // más altas en los últimos meses (crecimiento)
    const t = Math.pow(r(), 0.6);
    const alta = new Date(desde.getTime() + Math.floor(t * dias) * 86400000);
    const origen = ORIGENES[Math.floor(r() * ORIGENES.length)];
    const negocio = NEGOCIOS[Math.floor(r() * NEGOCIOS.length)];
    const id = `cli-${i + 1}`;
    const usuario = nombre.split(' ')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

    clientes.push({
      id,
      nombre,
      negocio: `${negocio} ${nombre.split(' ')[1]}`,
      email: `${usuario}${i}@ejemplo.com`,
      telefono: null,
      instagram: `@${usuario}.${negocio.toLowerCase().replace(/[^a-z]/g, '')}`,
      origen,
      notas: null,
      created_at: iso(alta),
    });
    eventos.push({ id: `ev-c-${i}`, tipo: 'cliente_nuevo', fuente: 'manual', descripcion: `${nombre} se sumó como cliente`, created_at: iso(alta) });

    // 1 o 2 apps por cliente
    const cuantas = r() < 0.25 ? 2 : 1;
    const elegidas = [...disponibles].sort(() => r() - 0.5).slice(0, cuantas);
    elegidas.forEach((app, j) => {
      const inicio = new Date(alta.getTime() + j * 15 * 86400000);
      if (inicio > hoy) return;
      const vida = (hoy.getTime() - inicio.getTime()) / 86400000;
      const cancela = vida > 45 && r() < 0.18;
      const fin = cancela ? new Date(inicio.getTime() + (45 + Math.floor(r() * (vida - 45))) * 86400000) : null;
      const estado = cancela ? 'cancelada' : r() < 0.06 ? 'pausada' : 'activa';
      const subId = `sub-${i}-${j}`;
      suscripciones.push({
        id: subId,
        cliente_id: id,
        app_id: app.id,
        estado,
        precio_mensual: app.precio_mensual,
        inicio: dia(inicio),
        fin: fin ? dia(fin) : null,
        mp_preapproval_id: null,
        created_at: iso(inicio),
      });
      eventos.push({ id: `ev-s-${subId}`, tipo: 'suscripcion_alta', fuente: 'mercadopago', descripcion: `${nombre} se suscribió a ${app.nombre}`, created_at: iso(inicio) });
      if (fin) {
        eventos.push({ id: `ev-b-${subId}`, tipo: 'suscripcion_baja', fuente: 'mercadopago', descripcion: `${nombre} canceló ${app.nombre}`, created_at: iso(fin) });
      }

      // un pago por mes mientras estuvo activa
      const hasta = fin ?? hoy;
      for (let k = 0, f = new Date(inicio); f <= hasta; k++, f = new Date(inicio.getFullYear(), inicio.getMonth() + k, inicio.getDate())) {
        if (estado === 'pausada' && hoy.getTime() - f.getTime() < 35 * 86400000) break;
        const rechazado = r() < 0.04;
        pagos.push({
          id: `pago-${subId}-${k}`,
          suscripcion_id: subId,
          cliente_id: id,
          app_id: app.id,
          monto: app.precio_mensual,
          moneda: 'ARS',
          estado: rechazado ? 'rechazado' : 'aprobado',
          metodo: r() < 0.85 ? 'mercadopago' : 'transferencia',
          mp_payment_id: null,
          pagado_at: iso(f),
          created_at: iso(f),
        });
      }
    });
  });

  // eventos de pagos recientes (para la actividad)
  pagos
    .filter((p) => hoy.getTime() - new Date(p.pagado_at).getTime() < 20 * 86400000)
    .forEach((p) => {
      const c = clientes.find((x) => x.id === p.cliente_id)!;
      const a = apps.find((x) => x.id === p.app_id)!;
      eventos.push({
        id: `ev-p-${p.id}`,
        tipo: p.estado === 'aprobado' ? 'pago_aprobado' : 'pago_rechazado',
        fuente: p.metodo === 'mercadopago' ? 'mercadopago' : 'manual',
        descripcion: `${p.estado === 'aprobado' ? 'Pago aprobado' : 'Pago rechazado'} de ${c.nombre} por ${a.nombre}`,
        created_at: p.pagado_at,
      });
    });

  eventos.sort((a, b) => b.created_at.localeCompare(a.created_at));
  pagos.sort((a, b) => b.pagado_at.localeCompare(a.pagado_at));
  clientes.sort((a, b) => b.created_at.localeCompare(a.created_at));

  return { apps, clientes, suscripciones, pagos, eventos };
}

/** Métricas de Meta Ads de ejemplo (últimos 30 días). */
export const metaDemo = {
  gasto: 186400,
  impresiones: 214300,
  clics: 3870,
  mensajes: 142,
  periodo: 'últimos 30 días',
};
