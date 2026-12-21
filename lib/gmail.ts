import { sql } from "./db";

/* Enviar emails desde el Gmail de la agencia (Gmail API, permiso gmail.send).
   Usa un cliente OAuth de Google de tipo «Aplicación web» (el del panel de SEO es de escritorio y no sirve):
   se guarda desde Oficina → Ajustes → Gmail (colección privada «secretos», id «gmail_cliente»)
   o con GMAIL_OAUTH_CLIENT_ID / GMAIL_OAUTH_CLIENT_SECRET en Vercel.
   El permiso se da una vez en /api/google/gmail/connect; el token de refresco se guarda en
   crm_records (colección privada «secretos», que no sale por ninguna API). */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/userinfo.email";

export async function clienteGmail(accountId: string): Promise<{ id: string; secret: string } | null> {
  const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${accountId} AND collection = 'secretos' AND id = 'gmail_cliente'`) as Array<{ data: { client_id?: string; client_secret?: string } }>;
  const d = rows[0]?.data;
  if (d?.client_id && d?.client_secret) return { id: d.client_id, secret: d.client_secret };
  if (process.env.GMAIL_OAUTH_CLIENT_ID && process.env.GMAIL_OAUTH_CLIENT_SECRET) return { id: process.env.GMAIL_OAUTH_CLIENT_ID, secret: process.env.GMAIL_OAUTH_CLIENT_SECRET };
  return null;
}

export async function guardarClienteGmail(accountId: string, client_id: string, client_secret: string) {
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${accountId}, 'secretos', 'gmail_cliente', ${JSON.stringify({ client_id, client_secret })}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

export function redirectUri(req: Request): string {
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}/api/google/gmail/callback`;
}

export async function guardarGmail(accountId: string, data: { refresh_token: string; email: string }) {
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${accountId}, 'secretos', 'gmail', ${JSON.stringify({ ...data, id: "gmail", conectado: new Date().toISOString() })}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

export async function estadoGmail(accountId: string): Promise<{ conectado: boolean; email?: string; cliente: boolean }> {
  const cliente = !!(await clienteGmail(accountId));
  const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${accountId} AND collection = 'secretos' AND id = 'gmail'`) as Array<{ data: { refresh_token?: string; email?: string } }>;
  const d = rows[0]?.data;
  return d?.refresh_token ? { conectado: true, email: d.email, cliente } : { conectado: false, cliente };
}

export async function accessToken(accountId: string): Promise<{ token: string; email: string }> {
  const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${accountId} AND collection = 'secretos' AND id = 'gmail'`) as Array<{ data: { refresh_token?: string; email?: string } }>;
  const d = rows[0]?.data;
  if (!d?.refresh_token) throw Object.assign(new Error("Gmail no está conectado: Oficina → Ajustes → Gmail."), { code: "server_not_connected" });
  const cli = await clienteGmail(accountId);
  if (!cli) throw Object.assign(new Error("Falta el cliente de Google para Gmail: Oficina → Ajustes → Gmail."), { code: "server_not_connected" });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cli.id,
      client_secret: cli.secret,
      refresh_token: d.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw Object.assign(new Error("Hay que volver a conectar Gmail."), { code: "needs_reauth" });
  return { token: j.access_token, email: d.email || "" };
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
const b64url = (s: string) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

export async function enviarGmail(accountId: string, m: {
  to: string[]; subject: string; body: string; attachments?: Array<{ filename: string; content: string; mimeType?: string }>;
}): Promise<{ id: string }> {
  const { token, email } = await accessToken(accountId);
  const boundary = "mp_" + Math.random().toString(36).slice(2);
  const lines = [
    ...(email ? [`From: ${email}`] : []),
    `To: ${m.to.join(", ")}`,
    `Subject: ${encHeader(m.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    b64(m.body).replace(/.{76}/g, "$&\r\n"),
  ];
  for (const a of m.attachments || []) {
    lines.push(
      `--${boundary}`,
      `Content-Type: ${a.mimeType || "application/pdf"}; name="${encHeader(a.filename)}"`,
      `Content-Disposition: attachment; filename="${encHeader(a.filename)}"`,
      "Content-Transfer-Encoding: base64",
      "",
      a.content.replace(/\s+/g, "").replace(/.{76}/g, "$&\r\n"),
    );
  }
  lines.push(`--${boundary}--`, "");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: b64url(lines.join("\r\n")) }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error("Gmail no ha aceptado el envío: " + (j?.error?.message || res.status)), { code: "tool_error" });
  return { id: j.id };
}
