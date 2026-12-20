import { Resend } from "resend";

/** Email del lado del servidor (avisos automáticos), sin pasar por una sesión de equipo. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return; // Email no configurado todavía: no rompemos el flujo por esto.
  const resend = new Resend(apiKey);
  await resend.emails.send({ from, to, subject, html }).catch(() => {});
}
