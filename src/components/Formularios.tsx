'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import {
  crearCheckoutPrueba,
  crearPlanMercadoPago,
  crearSuscripcion,
  darLicenciaManual,
  guardarApp,
  guardarCliente,
  registrarPago,
  revocarLicencia,
  borrarApp,
  type Resultado,
} from '@/lib/actions';
import type { App, Cliente } from '@/lib/types';
import { METODOS_PAGO, ORIGENES } from '@/lib/types';

function Enviar({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--negro" disabled={pending}>
      {pending ? 'Guardando…' : children}
    </button>
  );
}

function EnviarBorde({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--borde btn--chico" disabled={pending}>
      {pending ? 'Creando…' : children}
    </button>
  );
}

function EnviarPeligro({
  children,
  disabled = false,
  pendiente = 'Revocando…',
}: {
  children: React.ReactNode;
  disabled?: boolean;
  pendiente?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn--peligro btn--chico" disabled={pending || disabled}>
      {pending ? pendiente : children}
    </button>
  );
}

function Mensaje({ r }: { r: Resultado }) {
  if (r.error) return <p className="aviso aviso--error" role="alert">{r.error}</p>;
  if (r.ok) return <p className="aviso aviso--ok" role="status">{r.ok}</p>;
  return null;
}

// ---------------------------------------------------------------------------

export function FormApp({ app, suscripciones = false }: { app?: App; suscripciones?: boolean }) {
  const [r, accion] = useActionState(guardarApp, {});
  const [tipo, setTipo] = useState<'unico' | 'mensual'>(suscripciones && app?.tipo === 'mensual' ? 'mensual' : 'unico');
  const mensual = tipo === 'mensual';
  return (
    <form action={accion} className="form">
      {app && <input type="hidden" name="id" value={app.id} />}
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="nombre">Nombre</label>
          <input id="nombre" name="nombre" defaultValue={app?.nombre} required />
        </div>
        <div className="campo">
          <label htmlFor="slug">Identificador</label>
          <input id="slug" name="slug" placeholder="presupuestos" defaultValue={app?.slug ?? ''} pattern="[a-z0-9-]+" />
        </div>
      </div>
      <p className="campo__ayuda" style={{ marginTop: '-0.5rem' }}>
        El identificador lo usa la microapp para el checkout y para chequear la licencia: minúsculas, sin espacios ni tildes. Vacío, sale del nombre.
      </p>
      <div className="campo">
        <label htmlFor="descripcion">Descripción de una línea</label>
        <input id="descripcion" name="descripcion" defaultValue={app?.descripcion} />
      </div>
      <div className="campo">
        <label htmlFor="url">Link de la app</label>
        <input id="url" name="url" type="url" placeholder="https://" defaultValue={app?.url ?? ''} />
        <p className="campo__ayuda">Ahí vuelve el comprador después de pagar y ahí lo lleva el mail. Solo esa dirección puede usar el checkout.</p>
      </div>
      <div className="form__fila">
        {suscripciones && (
          <div className="campo">
            <label htmlFor="tipo">Cómo se cobra</label>
            <select id="tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value === 'mensual' ? 'mensual' : 'unico')}>
              <option value="unico">Pago único</option>
              <option value="mensual">Suscripción mensual</option>
            </select>
          </div>
        )}
        {mensual ? (
          <div className="campo">
            <label htmlFor="precio_mensual">Precio por mes</label>
            <span className="con-pesos">
              <input id="precio_mensual" name="precio_mensual" inputMode="decimal" defaultValue={app?.precio_mensual || ''} required />
            </span>
          </div>
        ) : (
          <div className="campo">
            <label htmlFor="precio">Precio</label>
            <span className="con-pesos">
              <input id="precio" name="precio" inputMode="decimal" defaultValue={app?.precio || ''} required />
            </span>
          </div>
        )}
      </div>
      {/* el precio que no se usa viaja igual, para no pisarlo al guardar */}
      {mensual ? (
        <input type="hidden" name="precio" value={app?.precio ?? 0} />
      ) : (
        suscripciones && <input type="hidden" name="precio_mensual" value={app?.precio_mensual ?? 0} />
      )}
      {mensual && (
        <p className="campo__ayuda" style={{ marginTop: '-0.5rem' }}>
          El checkout crea la suscripción a nombre de quien entra a la app, y la licencia se corta sola si deja de pagar.
        </p>
      )}
      {mensual ? (
        <details className="avanzado">
          <summary>Plan de Mercado Pago (opcional)</summary>
          <div className="campo">
            <label htmlFor="mp_plan_id">Id del plan</label>
            <input id="mp_plan_id" name="mp_plan_id" defaultValue={app?.mp_plan_id ?? ''} />
            <p className="campo__ayuda">Solo para suscripciones hechas con el link del plan. Las que arranca la app no lo necesitan.</p>
          </div>
        </details>
      ) : (
        suscripciones && <input type="hidden" name="mp_plan_id" value={app?.mp_plan_id ?? ''} />
      )}
      <label className="check">
        <input type="checkbox" name="activa" defaultChecked={app?.activa ?? false} />
        <span>
          <strong>Activa: se puede comprar</strong>
          <span className="campo__ayuda">Necesita {mensual ? 'precio por mes' : 'precio'} y link de la app.</span>
        </span>
      </label>
      <Mensaje r={r} />
      <div>
        <Enviar>{app ? 'Guardar cambios' : 'Crear app'}</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormCheckoutPrueba({ appId }: { appId: string }) {
  const [r, accion] = useActionState(crearCheckoutPrueba, {});
  return (
    <form action={accion} className="form">
      <input type="hidden" name="id" value={appId} />
      <div className="campo">
        <label htmlFor="cp-email">mail del comprador de prueba</label>
        <input id="cp-email" name="email" type="email" autoComplete="off" required />
        <p className="campo__ayuda">Le llega la licencia y el mail de compra a este mail, no al de la cuenta que paga.</p>
      </div>
      <Mensaje r={r} />
      {r.url && (
        <p>
          <a className="btn btn--naranja btn--chico" href={r.url} target="_blank" rel="noopener">
            Ir a pagar
          </a>
        </p>
      )}
      <div>
        <EnviarBorde>Crear checkout de prueba</EnviarBorde>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormDarLicencia({ apps, email, appId }: { apps: App[]; email?: string; appId?: string }) {
  const [r, accion] = useActionState(darLicenciaManual, {});
  // también las inactivas: los pilotos prueban la app antes de que salga a la venta
  const elegibles = apps;
  if (!elegibles.length) return <p className="bloque__sub">Primero creá una app.</p>;

  return (
    <form action={accion} className="form">
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="dl-email">mail del comprador</label>
          <input id="dl-email" name="email" type="email" autoComplete="off" defaultValue={email} required />
        </div>
        <div className="campo">
          <label htmlFor="dl-app">app</label>
          <select id="dl-app" name="app_id" defaultValue={appId ?? elegibles[0].id}>
            {elegibles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
                {a.activa ? '' : ' (inactiva)'}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form__fila">
        <div className="campo">
          <label htmlFor="dl-monto">cobrado por fuera (opcional)</label>
          <span className="con-pesos">
            <input id="dl-monto" name="monto" inputMode="decimal" placeholder="0" />
          </span>
          <p className="campo__ayuda">Si te pagó por transferencia, poné el monto y entra en Pagos. Para pilotos o regalos, dejalo vacío.</p>
        </div>
        <div className="campo">
          <label htmlFor="dl-metodo">método</label>
          <select id="dl-metodo" name="metodo" defaultValue="transferencia">
            <option value="transferencia">{METODOS_PAGO.transferencia}</option>
            <option value="efectivo">{METODOS_PAGO.efectivo}</option>
            <option value="otro">{METODOS_PAGO.otro}</option>
          </select>
        </div>
      </div>
      <label className="check">
        <input type="checkbox" name="avisar" defaultChecked />
        <span>
          <strong>Mandarle el mail de compra</strong>
          <span className="campo__ayuda">El mismo &quot;Ya es tuya&quot; que recibe quien compra, con el link a la app.</span>
        </span>
      </label>
      <Mensaje r={r} />
      <div>
        <Enviar>Dar licencia</Enviar>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------

/** Borrar app con confirmación: hay que escribir el identificador. */
export function BotonBorrarApp({ app, licencias, pagos }: { app: App; licencias: number; pagos: number }) {
  const [r, accion] = useActionState(borrarApp, {});
  const [confirmar, setConfirmar] = useState(false);
  const [texto, setTexto] = useState('');

  if (!confirmar) {
    return (
      <button type="button" className="btn btn--borde btn--chico" onClick={() => setConfirmar(true)}>
        Borrar app
      </button>
    );
  }
  return (
    <form action={accion} className="confirmar" aria-label={`Confirmar borrar ${app.nombre}`}>
      <input type="hidden" name="id" value={app.id} />
      <p className="confirmar__texto">
        Se borra {app.nombre}
        {licencias > 0 && (
          <>
            {' '}
            y sus <strong>{licencias} {licencias === 1 ? 'licencia' : 'licencias'}</strong>: quien la tenga pierde el acceso
          </>
        )}
        .{pagos > 0 && ` Los ${pagos} pagos quedan registrados, pero sin app.`} No se puede deshacer.
      </p>
      <div className="campo">
        <label htmlFor="borrar-confirmacion">
          escribí <code>{app.slug}</code> para confirmar
        </label>
        <input
          id="borrar-confirmacion"
          name="confirmacion"
          autoComplete="off"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </div>
      <Mensaje r={r} />
      <div className="confirmar__botones">
        <EnviarPeligro disabled={texto !== app.slug} pendiente="Borrando…">
          Borrar para siempre
        </EnviarPeligro>
        <button type="button" className="btn btn--borde btn--chico" onClick={() => setConfirmar(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Revocar con confirmación: primero pregunta, después revoca. */
export function BotonRevocar({ licenciaId, email, app }: { licenciaId: string; email: string; app: string }) {
  const [r, accion] = useActionState(revocarLicencia, {});
  const [confirmar, setConfirmar] = useState(false);

  if (r.ok) return <p className="aviso aviso--ok" role="status">{r.ok}</p>;
  if (!confirmar) {
    return (
      <button type="button" className="btn btn--borde btn--chico" onClick={() => setConfirmar(true)}>
        Revocar licencia
      </button>
    );
  }
  return (
    <form action={accion} className="confirmar" role="group" aria-label={`Confirmar revocar ${app}`}>
      <input type="hidden" name="id" value={licenciaId} />
      <input type="hidden" name="email" value={email} />
      <p className="confirmar__texto">
        {email} pierde el acceso a {app}. La plata no se devuelve sola: si corresponde, hacelo desde Mercado Pago.
      </p>
      <Mensaje r={r} />
      <div className="confirmar__botones">
        <EnviarPeligro>Sí, revocar</EnviarPeligro>
        <button type="button" className="btn btn--borde btn--chico" onClick={() => setConfirmar(false)}>
          Cancelar
        </button>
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
  const elegibles = apps.filter((a) => a.activa);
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
          <span className="con-pesos">
            <input id="precio_sub" name="precio_mensual" inputMode="decimal" key={appId} defaultValue={precio} required />
          </span>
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
          <span className="con-pesos">
            <input id="monto" name="monto" inputMode="decimal" key={subId} defaultValue={monto} required />
          </span>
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
