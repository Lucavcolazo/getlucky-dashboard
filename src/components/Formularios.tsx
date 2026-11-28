'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import {
  crearPlanMercadoPago,
  crearSuscripcion,
  guardarApp,
  guardarCliente,
  registrarPago,
  type Resultado,
} from '@/lib/actions';
import type { App, Cliente } from '@/lib/types';
import { ESTADOS_APP, METODOS_PAGO, ORIGENES } from '@/lib/types';

function Enviar({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--negro" disabled={pending}>
      {pending ? 'Guardando…' : children}
    </button>
  );
}

function Mensaje({ r }: { r: Resultado }) {
  if (r.error) return <p className="aviso aviso--error" role="alert">{r.error}</p>;
  if (r.ok) return <p className="aviso aviso--ok" role="status">{r.ok}</p>;
  return null;
}

// ---------------------------------------------------------------------------

export function FormApp({ app }: { app?: App }) {
  const [r, accion] = useActionState(guardarApp, {});
  return (
    <form action={accion} className="form">
      {app && <input type="hidden" name="id" value={app.id} />}
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="nombre">nombre</label>
          <input id="nombre" name="nombre" defaultValue={app?.nombre} required />
        </div>
        <div className="campo">
          <label htmlFor="estado">estado</label>
          <select id="estado" name="estado" defaultValue={app?.estado ?? 'borrador'}>
            {Object.entries(ESTADOS_APP).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="precio_mensual">precio por mes (ARS)</label>
          <input id="precio_mensual" name="precio_mensual" inputMode="decimal" defaultValue={app?.precio_mensual ?? ''} required />
        </div>
      </div>
      <div className="campo">
        <label htmlFor="descripcion">descripción de una línea</label>
        <input id="descripcion" name="descripcion" defaultValue={app?.descripcion} />
      </div>
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="url">link de la app</label>
          <input id="url" name="url" type="url" placeholder="https://" defaultValue={app?.url ?? ''} />
        </div>
        <div className="campo">
          <label htmlFor="mp_plan_id">plan de Mercado Pago</label>
          <input id="mp_plan_id" name="mp_plan_id" defaultValue={app?.mp_plan_id ?? ''} />
          <p className="campo__ayuda">El id del plan de suscripción. Con esto los pagos se asignan solos a esta app.</p>
        </div>
      </div>
      <Mensaje r={r} />
      <div>
        <Enviar>{app ? 'Guardar cambios' : 'Crear app'}</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormPlanMp({ appId }: { appId: string }) {
  const [r, accion] = useActionState(crearPlanMercadoPago, {});
  return (
    <form action={accion} className="form">
      <input type="hidden" name="id" value={appId} />
      <Mensaje r={r} />
      <div>
        <Enviar>Crear plan en Mercado Pago</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormCliente({ cliente }: { cliente?: Cliente }) {
  const [r, accion] = useActionState(guardarCliente, {});
  return (
    <form action={accion} className="form">
      {cliente && <input type="hidden" name="id" value={cliente.id} />}
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="nombre">nombre</label>
          <input id="nombre" name="nombre" defaultValue={cliente?.nombre} required />
        </div>
        <div className="campo">
          <label htmlFor="negocio">negocio</label>
          <input id="negocio" name="negocio" defaultValue={cliente?.negocio ?? ''} />
        </div>
      </div>
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="instagram">instagram</label>
          <input id="instagram" name="instagram" placeholder="@usuario" defaultValue={cliente?.instagram ?? ''} />
        </div>
        <div className="campo">
          <label htmlFor="email">mail</label>
          <input id="email" name="email" type="email" defaultValue={cliente?.email ?? ''} />
        </div>
        <div className="campo">
          <label htmlFor="telefono">teléfono</label>
          <input id="telefono" name="telefono" type="tel" defaultValue={cliente?.telefono ?? ''} />
        </div>
      </div>
      <div className="campo">
        <label htmlFor="origen">cómo llegó</label>
        <select id="origen" name="origen" defaultValue={cliente?.origen ?? 'organico'}>
          {Object.entries(ORIGENES).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="notas">notas</label>
        <textarea id="notas" name="notas" defaultValue={cliente?.notas ?? ''} />
      </div>
      <Mensaje r={r} />
      <div>
        <Enviar>{cliente ? 'Guardar cambios' : 'Crear cliente'}</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormSuscripcion({ clienteId, apps }: { clienteId: string; apps: App[] }) {
  const [r, accion] = useActionState(crearSuscripcion, {});
  const elegibles = apps.filter((a) => a.estado !== 'borrador');
  const [appId, setAppId] = useState(elegibles[0]?.id ?? '');
  const precio = elegibles.find((a) => a.id === appId)?.precio_mensual ?? '';

  if (!elegibles.length) return <p className="bloque__sub">Primero creá una app.</p>;

  return (
    <form action={accion} className="form">
      <input type="hidden" name="cliente_id" value={clienteId} />
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="app_id">app</label>
          <select id="app_id" name="app_id" value={appId} onChange={(e) => setAppId(e.target.value)}>
            {elegibles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="precio_sub">precio por mes</label>
          <input id="precio_sub" name="precio_mensual" inputMode="decimal" key={appId} defaultValue={precio} required />
        </div>
        <div className="campo">
          <label htmlFor="inicio">desde</label>
          <input id="inicio" name="inicio" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
      </div>
      <Mensaje r={r} />
      <div>
        <Enviar>Agregar suscripción</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormPago({
  opciones,
}: {
  opciones: { id: string; label: string; precio: number }[];
}) {
  const [r, accion] = useActionState(registrarPago, {});
  const [subId, setSubId] = useState(opciones[0]?.id ?? '');
  const monto = opciones.find((o) => o.id === subId)?.precio ?? '';

  if (!opciones.length) return <p className="bloque__sub">No hay suscripciones activas para registrar pagos.</p>;

  return (
    <form action={accion} className="form">
      <div className="campo">
        <label htmlFor="suscripcion_id">suscripción</label>
        <select id="suscripcion_id" name="suscripcion_id" value={subId} onChange={(e) => setSubId(e.target.value)}>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="monto">monto (ARS)</label>
          <input id="monto" name="monto" inputMode="decimal" key={subId} defaultValue={monto} required />
        </div>
        <div className="campo">
          <label htmlFor="metodo">método</label>
          <select id="metodo" name="metodo" defaultValue="transferencia">
            {Object.entries(METODOS_PAGO).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="pagado_at">fecha</label>
          <input id="pagado_at" name="pagado_at" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
      </div>
      <Mensaje r={r} />
      <div>
        <Enviar>Registrar pago</Enviar>
      </div>
    </form>
  );
}
