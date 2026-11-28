import { Copiar } from '@/components/Copiar';
import { Encabezado } from '@/components/ui';
import { config, estadoConexiones, isDemo, suscripcionesActivas } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { hace } from '@/lib/format';
import { chequearLicencias } from '@/lib/licencias';
import { verificarToken, type EstadoToken } from '@/lib/mercadopago';
import { supabaseAdmin } from '@/lib/supabase/admin';
import styles from './conexiones.module.css';

export const metadata = { title: 'Conexiones' };

function Estado({ ok, si = 'conectado', no = 'sin conectar' }: { ok: boolean; si?: string; no?: string }) {
  return <span className={`chip ${ok ? 'chip--ok' : 'chip--alerta'}`}>{ok ? si : no}</span>;
}

function Paso({ hecho, children }: { hecho: boolean; children: React.ReactNode }) {
  return (
    <li className={styles.paso} data-hecho={hecho}>
      <span className={styles.check} aria-hidden="true">
        {hecho ? '✓' : ''}
      </span>
      <span>
        {children}
        <span className="sr-only">{hecho ? ' (hecho)' : ' (pendiente)'}</span>
      </span>
    </li>
  );
}

/** Estado real del Access Token: válido, de producción y con permiso para leer pagos. */
function EstadoTokenMp({ t }: { t: EstadoToken }) {
  const filas: { ok: boolean; label: string; texto: React.ReactNode }[] = t.ok
    ? [
        { ok: true, label: 'token', texto: <>válido · cuenta <strong>{t.cuenta}</strong></> },
        {
          ok: Boolean(t.produccion),
          label: 'tipo',
          texto: t.produccion ? 'producción: cobra de verdad' : 'de prueba: no cobra de verdad, usá el de producción',
        },
        {
          ok: Boolean(t.pagos?.ok),
          label: 'lectura de pagos',
          texto: t.pagos?.ok ? 'puede leer los pagos de la cuenta (lo que necesita el webhook)' : t.pagos?.motivo,
        },
      ]
    : [{ ok: false, label: 'token', texto: <>rechazado: {t.motivo}</> }];
  const todoOk = filas.every((f) => f.ok);
  return (
    <div className={`aviso ${todoOk ? 'aviso--ok' : 'aviso--error'}`} role="status">
      <dl className={styles.token}>
        {filas.map((f) => (
          <div key={f.label}>
            <dt>
              <span aria-hidden="true">{f.ok ? '✓' : '✕'}</span> {f.label}
            </dt>
            <dd>{f.texto}</dd>
          </div>
        ))}
      </dl>
      {todoOk && (
        <p className={styles.tokenNota}>
          Si la notificación de prueba de Mercado Pago da 401 o 404, es normal: trae un pago inventado (123456) que no es de tu cuenta. El
          webhook la registra como prueba y responde 200.
        </p>
      )}
    </div>
  );
}

export default async function ConexionesPage() {
  const c = estadoConexiones();
  const d = await getDatos();
  const webhook = `${config.appUrl.replace(/\/$/, '')}/api/webhooks/mercadopago`;
  const ultimoMp = d.eventos.find((e) => e.fuente === 'mercadopago');
  const appsConLink = d.apps.filter((a) => a.mp_link_pago).length;
  const token = c.mercadopago && !isDemo ? await verificarToken() : null;
  const licencias = c.supabaseServiceRole && !isDemo ? await chequearLicencias(supabaseAdmin()) : null;
  const erroresWebhook = d.eventos.filter((e) => e.tipo === 'webhook_error').slice(0, 3);

  return (
    <div className="pagina">
      <Encabezado
        etiqueta="// conexiones"
        titulo="Conexiones."
        bajada="Lo que alimenta el panel. Las claves van en las variables de entorno del servidor, nunca acá."
      />

      <section id="supabase" className={`bloque ${styles.conexion}`} aria-labelledby="t-sb">
        <div className={styles.head}>
          <div>
            <h2 id="t-sb" className="bloque__titulo">
              Base de datos
            </h2>
            <p className="bloque__sub">Supabase: login y licencias de las microapps, y los datos de este panel. Los datos de cada comprador quedan en su dispositivo.</p>
          </div>
          <Estado ok={c.supabase && !d.aviso && Boolean(licencias?.ok)} no={c.supabase ? 'falta configurar' : 'sin conectar'} />
        </div>
        {licencias && !licencias.ok && (
          <p className="aviso aviso--error" role="status">
            El servidor no puede escribir licencias: {licencias.motivo}.
          </p>
        )}
        <ol className={styles.pasos}>
          <Paso hecho={c.supabase}>
            Creá un proyecto en <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> y copiá la URL y la
            clave <code>anon</code> en <code>NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
          </Paso>
          <Paso hecho={c.supabase && !isDemo}>
            En el SQL Editor ejecutá <code>supabase/schema.sql</code> y agregá tu mail a la tabla <code>admins</code>.
          </Paso>
          <Paso hecho={c.supabase && !isDemo && !d.aviso}>
            Ejecutá también <code>supabase/migrations/002_pago_unico.sql</code>: crea <code>core.licencias</code>.
          </Paso>
          <Paso hecho={Boolean(licencias?.ok)}>
            En Settings &gt; API &gt; Exposed schemas agregá <code>core</code>. Lo usan el webhook y las microapps para leer la licencia.
          </Paso>
          <Paso hecho={c.supabaseServiceRole}>
            Copiá la clave <code>service_role</code> en <code>SUPABASE_SERVICE_ROLE_KEY</code>. Solo vive en el servidor: crea licencias e
            invita compradores.
          </Paso>
          <Paso hecho={c.adminEmail}>
            Poné tu mail en <code>ADMIN_EMAIL</code>. Es el único que puede entrar a este panel.
          </Paso>
        </ol>
        <div>
          <p className="etiqueta">// a mano en supabase (no se puede chequear desde acá)</p>
          <ul className={styles.lista}>
            <li>
              Authentication &gt; URL Configuration &gt; Redirect URLs: la URL de cada microapp. La invitación lleva ahí.
            </li>
            <li>
              Authentication &gt; Sign In / Providers: desactivá <strong>Allow new users to sign up</strong>. Las invitaciones siguen andando.
            </li>
            <li>
              Antes de vender: SMTP propio (por ejemplo Resend) en Authentication &gt; Emails. El mail que trae Supabase manda muy pocos por
              hora y las invitaciones se pueden trabar.
            </li>
          </ul>
        </div>
      </section>

      <section id="mercadopago" className={`bloque ${styles.conexion}`} aria-labelledby="t-mp">
        <div className={styles.head}>
          <div>
            <h2 id="t-mp" className="bloque__titulo">
              Mercado Pago
            </h2>
            <p className="bloque__sub">Cada pago aprobado crea la licencia y le manda el acceso al comprador.</p>
          </div>
          <Estado ok={c.mercadopago && c.mercadopagoSecret} si="conectado" no={c.mercadopago ? 'falta la clave del webhook' : 'sin conectar'} />
        </div>

        {token && <EstadoTokenMp t={token} />}

        <div className={styles.webhook}>
          <p className="etiqueta">url del webhook</p>
          <div className={styles.webhookFila}>
            <code>{webhook}</code>
            <Copiar texto={webhook} />
          </div>
          {config.appUrl.includes('localhost') && (
            <p className="campo__ayuda">
              Mercado Pago no puede llegar a localhost. Cuando publiques el panel, poné su URL en <code>NEXT_PUBLIC_APP_URL</code>.
            </p>
          )}
        </div>

        <ol className={styles.pasos}>
          <Paso hecho={c.mercadopago}>
            En <a href="https://www.mercadopago.com.ar/developers/panel/app" target="_blank" rel="noopener">Tus integraciones</a> creá una
            aplicación y copiá el Access Token de producción en <code>MERCADOPAGO_ACCESS_TOKEN</code>.
          </Paso>
          <Paso hecho={c.mercadopagoSecret}>
            En Webhooks pegá la URL de arriba, marcá el evento <strong>Pagos</strong>
            {suscripcionesActivas && (
              <>
                {' '}
                y <strong>Planes y suscripciones</strong>
              </>
            )}
            , y copiá la clave secreta en <code>MERCADOPAGO_WEBHOOK_SECRET</code>.
          </Paso>
          <Paso hecho={appsConLink > 0}>
            Desde cada app, tocá <strong>Crear link de pago</strong> ({appsConLink} de {d.apps.length} listas).
          </Paso>
        </ol>
        <p className="bloque__sub">
          Última notificación: {ultimoMp ? `${ultimoMp.descripcion} · ${hace(ultimoMp.created_at)}` : 'ninguna todavía'}
        </p>
        {erroresWebhook.length > 0 && (
          <div>
            <p className="etiqueta">// últimos errores del webhook</p>
            <ul className={styles.lista}>
              {erroresWebhook.map((e) => (
                <li key={e.id}>
                  {e.descripcion} · {hace(e.created_at)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section id="meta" className={`bloque ${styles.conexion}`} aria-labelledby="t-meta">
        <div className={styles.head}>
          <div>
            <h2 id="t-meta" className="bloque__titulo">
              Meta Ads
            </h2>
            <p className="bloque__sub">Cuánto invertís en publicidad y cuánto vuelve en ventas. Se ve en Estadísticas.</p>
          </div>
          <Estado ok={c.meta} no="preparada, sin conectar" />
        </div>
        <ol className={styles.pasos}>
          <Paso hecho={c.meta}>
            En <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Business Manager</a> creá un usuario
            del sistema, dale acceso a tu cuenta publicitaria y generá un token con permiso <code>ads_read</code>.
          </Paso>
          <Paso hecho={c.meta}>
            Pegá el token en <code>META_ACCESS_TOKEN</code> y el id de la cuenta (empieza con <code>act_</code>) en{' '}
            <code>META_AD_ACCOUNT_ID</code>.
          </Paso>
        </ol>
      </section>

      <section id="instagram" className={`bloque ${styles.conexion}`} aria-labelledby="t-ig">
        <div className={styles.head}>
          <div>
            <h2 id="t-ig" className="bloque__titulo">
              Instagram
            </h2>
            <p className="bloque__sub">El canal de contacto de la landing y donde mandás los links de pago por MD.</p>
          </div>
          <span className="chip chip--ok">@getlucky.dev</span>
        </div>
        <p>
          <a className="btn btn--borde btn--chico" href="https://www.instagram.com/getlucky.dev/" target="_blank" rel="noopener">
            Abrir perfil
          </a>
        </p>
      </section>
    </div>
  );
}
