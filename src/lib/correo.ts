import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';

// Mails propios de getLucky(), por el SMTP de Gmail (contraseña de aplicación).
// Variables: SMTP_USER y SMTP_PASS. Solo en el servidor.

// El remitente es la misma cuenta de SMTP_USER (Gmail no deja mandar como otra dirección).
// No se escribe el mail en el código: Netlify frena el deploy si encuentra el valor de una
// variable de entorno en el repo.
const remitente = () => `getLucky() <${process.env.SMTP_USER}>`;
const CARPETA_PLANTILLAS = path.join(process.cwd(), 'emails');

export const smtpConfigurado = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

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

/** Mail "Ya es tuya" al comprador, con la plantilla emails/compra-confirmada.html. Tira error si falla. */
export async function enviarCompraConfirmada({ email, nombreApp, urlApp }: { email: string; nombreApp: string; urlApp: string }) {
  const plantilla = await readFile(path.join(CARPETA_PLANTILLAS, 'compra-confirmada.html'), 'utf8');
  const html = completarPlantilla(plantilla, { nombre_app: nombreApp, email, url_app: urlApp });
  await smtp().sendMail({
    from: remitente(),
    to: email,
    subject: `Ya es tuya: ${nombreApp}`,
    html,
  });
}
