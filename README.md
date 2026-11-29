# getLucky() · dashboard

El panel de getLucky(): vende las microapps, da licencias en Supabase (`core.licencias`) y recibe los webhooks de Mercado Pago. Corre en Cloudflare Workers.

## Cómo correrlo

```bash
npm install
npm run dev            # http://localhost:3000
```

Sin las variables de Supabase arranca en modo demo, con datos de ejemplo. La lista completa de variables está en `.env.example`.

## Claves en tu compu

Las claves secretas (`SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, `MERCADOPAGO_*`, `SMTP_*`, `META_*`) van en `.dev.vars` (no se sube a git). Lo leen `npm run dev` y la prueba local de Cloudflare. **No las pongas en `.env`, `.env.local` ni ningún `.env*`**: el build de Cloudflare empaqueta esos archivos y la clave terminaría adentro del Worker.

En `.env.local` (para `npm run dev`) y en `.env.production.local` (para el build de Cloudflare) van solo los valores públicos `NEXT_PUBLIC_*`. Ojo: esos se fijan en el momento del build, así que `NEXT_PUBLIC_APP_URL` y `NEXT_PUBLIC_LANDING_URL` tienen que estar bien en `.env.production.local` **antes** de `npm run cf:deploy`.

## Publicar en Cloudflare

Corre en Cloudflare Workers con el adaptador de OpenNext (`open-next.config.ts`, `wrangler.jsonc`).

```bash
npm run cf:preview     # build de Cloudflare y prueba local en http://localhost:8787
npx wrangler login     # una vez, con tu cuenta de Cloudflare
npm run cf:deploy      # build y publicación
```

Las claves de producción se cargan una vez como secretos del Worker (no van en ningún archivo). Cada comando te pide el valor:

```bash
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put ADMIN_EMAIL              # uno o varios, separados por coma
npx wrangler secret put MERCADOPAGO_ACCESS_TOKEN
npx wrangler secret put MERCADOPAGO_WEBHOOK_SECRET
npx wrangler secret put SMTP_USER
npx wrangler secret put SMTP_PASS
npx wrangler secret put BREVO_API_KEY            # opcional: el mail sale por Brevo en vez de Gmail
npx wrangler secret put META_ACCESS_TOKEN          # opcional, cuando haya campañas
npx wrangler secret put META_AD_ACCOUNT_ID         # opcional
npx wrangler secret put CHECKOUT_ORIGENES_EXTRA    # opcional
```

Si preferís publicar una sola vez con todo adentro: poné las mismas claves en `.prod.vars` (JSON `{"NOMBRE": "valor"}` o `NOMBRE=valor`; JSON es más seguro si alguna clave tiene `$`. No se sube a git y no empieza con `.env`, así el build no lo agarra) y en vez de `npm run cf:deploy` corré:

```bash
npm run cf:build && npx wrangler deploy --secrets-file .prod.vars
```

`SUSCRIPCIONES_ACTIVAS` no es secreta: está en `vars` de `wrangler.jsonc`. Para prender las suscripciones, cambiala a `"true"` ahí y publicá.

Después del primer deploy:

- En Mercado Pago (Tus integraciones > tu aplicación > Webhooks) cambiá la URL a `https://<tu-worker>.workers.dev/api/webhooks/mercadopago`.
- Si la URL del Worker no es la que pusiste en `NEXT_PUBLIC_APP_URL`, corregila en `.env.production.local` (solo cambia la URL que muestra Conexiones; se arregla en el próximo deploy, no hace falta uno aparte).

Ojo con dos cosas:

- El adaptador avisa que el `proxy.ts` de Next 16 en Cloudflare es experimental. Probado en local con wrangler: redirección al login, login y webhook (con firma válida) andan.
- **Mail de compra.** La plantilla está en `emails/compra-confirmada.ts` (en un Worker no hay disco para leer un `.html`). Sale por el SMTP de Gmail (`SMTP_USER` y `SMTP_PASS`) con nodemailer, que en Workers depende de los sockets TCP. Si eso no anda, creá una cuenta en Brevo, verificá `SMTP_USER` como remitente y cargá `npx wrangler secret put BREVO_API_KEY`: desde ahí el mail sale por su API HTTP, sin volver a publicar. Si el mail falla, la licencia se crea igual y el error queda en Actividad (`mail_error`).
