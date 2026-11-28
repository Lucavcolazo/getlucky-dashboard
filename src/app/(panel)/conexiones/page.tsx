import { Copiar } from '@/components/Copiar';
import { Encabezado } from '@/components/ui';
import { config, estadoConexiones, isDemo } from '@/lib/config';
import { getDatos } from '@/lib/data';
import { hace } from '@/lib/format';
import { verificarToken } from '@/lib/mercadopago';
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

export default async function ConexionesPage() {
  const c = estadoConexiones();
  const d = await getDatos();
  const webhook = `${config.appUrl.replace(/\/$/, '')}/api/webhooks/mercadopago`;
  const ultimoMp = d.eventos.find((e) => e.fuente === 'mercadopago');
  const appsConPlan = d.apps.filter((a) => a.mp_plan_id).length;
  const token = c.mercadopago && !isDemo ? await verificarToken() : null;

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
            <p className="bloque__sub">Supabase: guarda apps, clientes, suscripciones y pagos.</p>
          </div>
          <Estado ok={c.supabase} />
        </div>
        <ol className={styles.pasos}>
          <Paso hecho={c.supabase}>
            Creá un proyecto en <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> y copiá la URL y la
            clave <code>anon</code> en <code>NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
          </Paso>
          <Paso hecho={c.supabase && !isDemo}>
            En el SQL Editor ejecutá <code>supabase/schema.sql</code> y agregá tu mail a la tabla <code>admins</code>.
          </Paso>
          <Paso hecho={c.supabase && !isDemo}>
            En Authentication &gt; Users creá tu usuario con ese mail y una contraseña.
          </Paso>
          <Paso hecho={c.supabaseServiceRole}>
            Copiá la clave <code>service_role</code> en <code>SUPABASE_SERVICE_ROLE_KEY</code> (la usa el webhook de Mercado Pago).
          </Paso>
        </ol>
      </section>

      <section id="mercadopago" className={`bloque ${styles.conexion}`} aria-labelledby="t-mp">
        <div className={styles.head}>
          <div>
            <h2 id="t-mp" className="bloque__titulo">
              Mercado Pago
            </h2>
            <p className="bloque__sub">Cada suscripción y cada cobro entran solos al panel.</p>
          </div>
          <Estado ok={c.mercadopago && c.mercadopagoSecret} si="conectado" no={c.mercadopago ? 'falta la clave del webhook' : 'sin conectar'} />
        </div>

        {token && (
          <p className={`aviso ${token.ok && token.produccion ? 'aviso--ok' : 'aviso--error'}`} role="status">
            {token.ok ? (
              token.produccion ? (
                <>
                  Access Token válido: cuenta <strong>{token.cuenta}</strong>.
                </>
              ) : (
                <>
                  El Access Token es de <strong>prueba</strong> ({token.cuenta}). Para cobrar de verdad usá el de producción.
                </>
              )
            ) : (
              <>Mercado Pago rechazó el Access Token: {token.motivo}. Revisá que sea el de producción y que esté completo.</>
            )}
          </p>
        )}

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
            En Webhooks pegá la URL de arriba, marcá los eventos <strong>Pagos</strong> y <strong>Planes y suscripciones</strong>, y copiá la
            clave secreta en <code>MERCADOPAGO_WEBHOOK_SECRET</code>.
          </Paso>
          <Paso hecho={appsConPlan > 0}>
            Creá un plan de suscripción por app y pegá su id en el campo &quot;plan de Mercado Pago&quot; de cada app ({appsConPlan} de{' '}
            {d.apps.length} listas).
          </Paso>
        </ol>
        <p className="bloque__sub">
          Última notificación: {ultimoMp ? `${ultimoMp.descripcion} · ${hace(ultimoMp.created_at)}` : 'ninguna todavía'}
        </p>
      </section>

      <section id="meta" className={`bloque ${styles.conexion}`} aria-labelledby="t-meta">
        <div className={styles.head}>
          <div>
            <h2 id="t-meta" className="bloque__titulo">
              Meta Ads
            </h2>
            <p className="bloque__sub">Cuánto invertís en publicidad y cuántos clientes te trae. Se ve en Estadísticas.</p>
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
          <Paso hecho={d.clientes.some((x) => x.origen === 'meta_ads')}>
            Cuando un cliente llegue por un anuncio, marcá &quot;Meta Ads&quot; en &quot;cómo llegó&quot;. Así se calcula el costo por cliente.
          </Paso>
        </ol>
      </section>

      <section id="instagram" className={`bloque ${styles.conexion}`} aria-labelledby="t-ig">
        <div className={styles.head}>
          <div>
            <h2 id="t-ig" className="bloque__titulo">
              Instagram
            </h2>
            <p className="bloque__sub">El canal de contacto de la landing. Desde cada cliente podés abrirle un MD.</p>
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
