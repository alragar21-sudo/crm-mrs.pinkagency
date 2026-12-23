import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";

/* Conexiones MCP de cada cliente (Meta Ads, Google, Metricool, ElevenLabs…).
   La Oficina habla directamente con el servidor MCP del proveedor (transporte HTTP de MCP).
   - Lo secreto (claves, tokens OAuth) vive en crm_records «secretos» y nunca vuelve al navegador.
   - Lo que se ve en la Oficina (nombre, estado, herramientas) va en «of_conexiones».
   - Si el servidor pide OAuth, se hace el flujo estándar de MCP: descubrimiento,
     registro automático del cliente, PKCE y refresco del token. */

export type Herr = { name: string; description: string; inputSchema: Record<string, unknown>; lectura: boolean };
export type Con = {
  id: string; cli: string; n: string; url: string;
  auth: "oauth" | "token" | "none";
  header?: string; valor?: string;
  prm?: string;
  oauth?: {
    client_id?: string; client_secret?: string; token_endpoint?: string; auth_endpoint?: string;
    verifier?: string; state?: string; redirect?: string; scope?: string; manual?: boolean;
    access_token?: string; refresh_token?: string; expires_at?: number;
  };
  tools?: Herr[];
};

const PROTO = "2025-06-18";
const sec = (id: string) => "mcp_" + id;

export async function leerCon(acc: string, id: string): Promise<Con | null> {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'secretos' AND id = ${sec(id)}`) as Array<{ data: Con }>;
  return r[0]?.data || null;
}
export async function guardarCon(acc: string, c: Con) {
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'secretos', ${sec(c.id)}, ${JSON.stringify(c)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
}
export async function guardarMeta(acc: string, c: Con, st: string, nota: string) {
  const meta = {
    cli: c.cli, n: c.n, url: c.url, auth: c.auth, st, nota: nota.slice(0, 300), at: new Date().toISOString(),
    tools: (c.tools || []).map((t) => ({ name: t.name, description: t.description.slice(0, 160), lectura: t.lectura })),
  };
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'of_conexiones', ${c.id}, ${JSON.stringify(meta)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
}
export async function borrarCon(acc: string, id: string) {
  await sql`DELETE FROM crm_records WHERE account_id = ${acc} AND ((collection = 'secretos' AND id = ${sec(id)}) OR (collection = 'of_conexiones' AND id = ${id}))`;
}
export async function conexionesDe(acc: string, cli: string): Promise<Con[]> {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'secretos' AND id LIKE 'mcp_%' AND data->>'cli' = ${cli}`) as Array<{ data: Con }>;
  return r.map((x) => x.data);
}

export class FaltaAutorizar extends Error {
  constructor(public prm?: string) { super("El servidor pide autorizar la cuenta."); this.name = "FaltaAutorizar"; }
}

async function cabeceras(acc: string, c: Con): Promise<Record<string, string>> {
  if (c.auth === "token" && c.valor) {
    const h = c.header || "Authorization";
    return { [h]: h.toLowerCase() === "authorization" && !/^\w+\s/.test(c.valor) ? "Bearer " + c.valor : c.valor };
  }
  if (c.auth === "oauth") {
    const o = c.oauth || {};
    if (!o.access_token) throw new FaltaAutorizar(c.prm);
    if (o.expires_at && o.expires_at < Date.now() + 60_000 && o.refresh_token && o.token_endpoint) {
      const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: o.refresh_token, client_id: o.client_id || "", resource: c.url });
      if (o.client_secret) body.set("client_secret", o.client_secret);
      const r = await fetch(o.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) throw new FaltaAutorizar(c.prm);
      o.access_token = j.access_token;
      if (j.refresh_token) o.refresh_token = j.refresh_token;
      o.expires_at = j.expires_in ? Date.now() + Number(j.expires_in) * 1000 : undefined;
      c.oauth = o;
      await guardarCon(acc, c);
    }
    return { Authorization: "Bearer " + o.access_token };
  }
  return {};
}

/** Token de acceso de una conexión ya autorizada (refrescado si hace falta), o "" si no tiene. Solo para el servidor. */
export async function tokenDe(acc: string, c: Con): Promise<string> {
  const h = await cabeceras(acc, c).catch(() => ({} as Record<string, string>));
  return (h.Authorization || "").replace(/^Bearer\s+/i, "");
}

async function post(c: Con, h: Record<string, string>, msg: Record<string, unknown>, sesion?: string) {
  const r = await fetch(c.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTO, ...(sesion ? { "Mcp-Session-Id": sesion } : {}), ...h },
    body: JSON.stringify(msg),
    signal: AbortSignal.timeout(45_000),
  });
  if (r.status === 401) {
    const w = r.headers.get("www-authenticate") || "";
    throw new FaltaAutorizar(/resource_metadata="([^"]+)"/.exec(w)?.[1]);
  }
  const s = r.headers.get("mcp-session-id") || sesion;
  if (msg.id === undefined) return { s, res: null };
  if (!r.ok) throw new Error(`El servidor respondió ${r.status}.`);
  const tipo = r.headers.get("content-type") || "";
  let res: Record<string, unknown> | null = null;
  if (tipo.includes("text/event-stream")) {
    const txt = await r.text();
    for (const ev of txt.split(/\r?\n\r?\n/)) {
      const data = ev.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
      if (!data) continue;
      try { const j = JSON.parse(data); if (j && j.id === msg.id) { res = j; break; } } catch { /* otro evento */ }
    }
  } else res = await r.json();
  if (!res) throw new Error("El servidor no ha devuelto respuesta.");
  if (res.error) throw new Error(String((res.error as { message?: string }).message || "Error del servidor MCP"));
  return { s, res: res.result as Record<string, unknown> };
}

async function sesion(acc: string, c: Con) {
  const h = await cabeceras(acc, c);
  const i = await post(c, h, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: PROTO, capabilities: {}, clientInfo: { name: "Oficina Mrs. Pink", version: "1.0.0" } } });
  await post(c, h, { jsonrpc: "2.0", method: "notifications/initialized" }, i.s).catch(() => {});
  return { h, s: i.s };
}

const LECTURA = /^(get|list|search|read|fetch|query|describe|find|lookup|retrieve|view|show|count|report|insights?|stats?|analy[sz]e|summar)/i;

export async function listarHerramientas(acc: string, c: Con): Promise<Herr[]> {
  const { h, s } = await sesion(acc, c);
  const out: Herr[] = [];
  let cursor: unknown = undefined;
  for (let k = 0; k < 5; k++) {
    const { res } = await post(c, h, { jsonrpc: "2.0", id: 2 + k, method: "tools/list", params: cursor ? { cursor } : {} }, s);
    for (const t of ((res?.tools as Array<Record<string, unknown>>) || [])) {
      const ann = (t.annotations || {}) as { readOnlyHint?: boolean };
      const name = String(t.name || "");
      out.push({ name, description: String(t.description || "").slice(0, 600), inputSchema: (t.inputSchema as Record<string, unknown>) || { type: "object", properties: {} }, lectura: ann.readOnlyHint === true || (ann.readOnlyHint !== false && LECTURA.test(name)) });
    }
    cursor = res?.nextCursor;
    if (!cursor) break;
  }
  return out.slice(0, 80);
}

export async function llamarHerramienta(acc: string, c: Con, tool: string, args: Record<string, unknown>): Promise<string> {
  const { h, s } = await sesion(acc, c);
  const { res } = await post(c, h, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: tool, arguments: args || {} } }, s);
  const partes = ((res?.content as Array<{ type: string; text?: string }>) || []).map((p) => (p.type === "text" ? p.text || "" : `[${p.type}]`));
  const txt = partes.join("\n") || JSON.stringify(res?.structuredContent || {});
  return (res?.isError ? "ERROR: " : "") + txt.slice(0, 30_000);
}

/* ---------- OAuth de MCP ---------- */
const b64u = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function getJSON(u: string) {
  try { const r = await fetch(u, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) }); return r.ok ? await r.json() : null; } catch { return null; }
}
function wellKnown(base: string, nombre: string) {
  const u = new URL(base), p = u.pathname.replace(/\/$/, "");
  return [`${u.origin}/.well-known/${nombre}${p}`, `${u.origin}/.well-known/${nombre}`, ...(p ? [`${u.origin}${p}/.well-known/${nombre}`] : [])];
}

export async function empezarOAuth(acc: string, c: Con, redirect: string): Promise<string> {
  let prm: Record<string, unknown> | null = c.prm ? await getJSON(c.prm) : null;
  if (!prm) for (const u of wellKnown(c.url, "oauth-protected-resource")) { prm = await getJSON(u); if (prm) break; }
  const as = String((prm?.authorization_servers as string[] | undefined)?.[0] || new URL(c.url).origin);
  let meta: Record<string, unknown> | null = null;
  for (const u of [...wellKnown(as, "oauth-authorization-server"), ...wellKnown(as, "openid-configuration")]) { meta = await getJSON(u); if (meta?.authorization_endpoint) break; meta = null; }
  if (!meta) throw new Error("Este servidor no publica cómo autorizarse. Prueba con una clave (token) en su lugar.");
  const o = c.oauth || {};
  if (!o.manual && (!o.client_id || o.redirect !== redirect)) {
    if (!meta.registration_endpoint) throw new Error("Este servidor no permite registrar la Oficina automáticamente. Pide al proveedor un token o un cliente OAuth.");
    const r = await fetch(String(meta.registration_endpoint), {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_name: "Oficina Mrs. Pink", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.client_id) throw new Error("El servidor no ha aceptado el registro de la Oficina.");
    o.client_id = j.client_id; o.client_secret = j.client_secret; o.redirect = redirect;
  }
  if (o.manual) o.redirect = redirect;
  o.token_endpoint = String(meta.token_endpoint); o.auth_endpoint = String(meta.authorization_endpoint);
  o.verifier = b64u(randomBytes(32)); o.state = randomBytes(16).toString("hex");
  const scopes = (prm?.scopes_supported as string[] | undefined) || [];
  o.scope = scopes.join(" ");
  c.oauth = o; c.auth = "oauth";
  await guardarCon(acc, c);
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'secretos', ${"mcpst_" + o.state}, ${JSON.stringify({ id: c.id, at: Date.now() })}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
  const q = new URLSearchParams({
    response_type: "code", client_id: o.client_id!, redirect_uri: redirect, state: o.state,
    code_challenge: b64u(createHash("sha256").update(o.verifier).digest()), code_challenge_method: "S256", resource: c.url,
    ...(o.scope ? { scope: o.scope } : {}),
  });
  return o.auth_endpoint + (o.auth_endpoint.includes("?") ? "&" : "?") + q.toString();
}

export async function terminarOAuth(acc: string, state: string, code: string): Promise<Con> {
  const r0 = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'secretos' AND id = ${"mcpst_" + state}`) as Array<{ data: { id: string; at: number } }>;
  const st = r0[0]?.data;
  await sql`DELETE FROM crm_records WHERE account_id = ${acc} AND collection = 'secretos' AND id = ${"mcpst_" + state}`;
  if (!st || Date.now() - st.at > 15 * 60_000) throw new Error("El permiso ha caducado. Vuelve a pulsar «Autorizar».");
  const c = await leerCon(acc, st.id);
  const o = c?.oauth;
  if (!c || !o || o.state !== state || !o.token_endpoint) throw new Error("Conexión no encontrada.");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: o.redirect || "", client_id: o.client_id || "", code_verifier: o.verifier || "", resource: c.url });
  if (o.client_secret) body.set("client_secret", o.client_secret);
  const r = await fetch(o.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("El proveedor no ha dado el permiso.");
  o.access_token = j.access_token; o.refresh_token = j.refresh_token;
  o.expires_at = j.expires_in ? Date.now() + Number(j.expires_in) * 1000 : undefined;
  delete o.verifier; delete o.state;
  c.oauth = o;
  await guardarCon(acc, c);
  return c;
}

/* Comprueba la conexión y deja su estado (y sus herramientas) a la vista de la Oficina. */
export async function probar(acc: string, c: Con): Promise<{ st: string; nota: string }> {
  try {
    c.tools = await listarHerramientas(acc, c);
    await guardarCon(acc, c);
    const lect = c.tools.filter((t) => t.lectura).length;
    const r = { st: "ok", nota: `${c.tools.length} herramientas · ${lect} de consulta que pueden usar las agentes` };
    await guardarMeta(acc, c, r.st, r.nota);
    return r;
  } catch (e) {
    if (e instanceof FaltaAutorizar) {
      if (e.prm) { c.prm = e.prm; }
      if (c.auth !== "token") c.auth = "oauth";
      await guardarCon(acc, c);
      const r = { st: "auth", nota: c.auth === "token" ? "La clave no es válida o ha caducado." : "Falta autorizar la cuenta: pulsa «Autorizar»." };
      await guardarMeta(acc, c, r.st, r.nota);
      return r;
    }
    const r = { st: "err", nota: (e as Error).message || "No responde." };
    await guardarMeta(acc, c, r.st, r.nota);
    return r;
  }
}
