import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import plantillaCompraConfirmada from '../../emails/compra-confirmada';

// Mails propios de getLucky(). Dos caminos, solo en el servidor:
// - Con BREVO_API_KEY: por la API HTTP de Brevo (un fetch común: no depende de sockets en Workers).
//   SMTP_USER tiene que estar verificado como remitente en Brevo.
// - Sin BREVO_API_KEY: por el SMTP de Gmail (SMTP_USER y SMTP_PASS, contraseña de aplicación).

// El remitente es la misma cuenta de SMTP_USER (Gmail no deja mandar como otra dirección).
// No se escribe el mail en el código: Netlify frena el deploy si encuentra el valor de una
// variable de entorno en el repo.
const remitente = () => `getLucky() <${process.env.SMTP_USER}>`;

export const smtpConfigurado = () => Boolean(process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.BREVO_API_KEY));

const escapar = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Reemplaza {{clave}} por su valor (escapado para HTML). Las claves sin valor quedan vacías. */
export function completarPlantilla(html: string, datos: Record<string, string>) {
  return html.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, clave: string) => escapar(datos[clave] ?? ''));
}

let transporte: Transporter | null = null;
function smtp() {
  if (!smtpConfigurado()) throw new Error('faltan SMTP_USER o SMTP_PASS');
  transporte ??= nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporte;
}

async function enviar({ to, subject, html }: { to: string; subject: string; html: string }) {
  const brevo = process.env.BREVO_API_KEY?.trim();
  if (!brevo) {
    await smtp().sendMail({ from: remitente(), to, subject, html });
    return;
  }
  if (!process.env.SMTP_USER) throw new Error('falta SMTP_USER (el remitente)');
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': brevo, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'getLucky()', email: process.env.SMTP_USER }, to: [{ email: to }], subject, htmlContent: html }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(`Brevo respondió ${res.status}${json?.message ? `: ${json.message}` : ''}`);
  }
}

/** Mail "Ya es tuya" al comprador, con la plantilla de emails/compra-confirmada.ts. Tira error si falla. */
export async function enviarCompraConfirmada({ email, nombreApp, urlApp }: { email: string; nombreApp: string; urlApp: string }) {
  const html = completarPlantilla(plantillaCompraConfirmada, { nombre_app: nombreApp, email, url_app: urlApp });
  await enviar({ to: email, subject: `Ya es tuya: ${nombreApp}`, html });
}
