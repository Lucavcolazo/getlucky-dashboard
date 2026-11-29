// Plantilla del mail "Ya es tuya". Vive en el código (no en un .html leído del disco)
// porque en Cloudflare Workers no hay disco: el archivo no se encuentra.
// Variables: {{nombre_app}}, {{email}}, {{url_app}} (las completa src/lib/correo.ts).
const plantilla = `<!doctype html>
<!-- PLANTILLA PROVISORIA: reemplazala por la definitiva. Variables: {{nombre_app}}, {{email}}, {{url_app}} -->
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Ya es tuya: {{nombre_app}}</title>
  </head>
  <body style="margin:0;padding:0;background:#ffffff;color:#111111;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
            <tr>
              <td style="font-size:26px;font-weight:700;line-height:1.25;padding-bottom:16px;">Ya es tuya: {{nombre_app}}</td>
            </tr>
            <tr>
              <td style="font-size:17px;line-height:1.5;padding-bottom:24px;">
                Tu compra está confirmada. Para entrar, abrí la app, tocá <strong>Ya la compré</strong> y poné este mail:
                <strong>{{email}}</strong>. Te mandamos un código de 6 dígitos para ingresar.
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:32px;">
                <a href="{{url_app}}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-size:17px;font-weight:700;padding:16px 28px;border-radius:8px;">Abrir {{nombre_app}}</a>
              </td>
            </tr>
            <tr>
              <td style="font-size:15px;line-height:1.5;color:#52525B;border-top:1px solid #D4D4D8;padding-top:16px;">
                getLucky()
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

export default plantilla;
