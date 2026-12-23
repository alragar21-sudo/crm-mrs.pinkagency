import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { conexionesDe, tokenDe } from "./mcp-remoto";
import { guardarLead, LAND_META, SUB_AGENCIA } from "./leads-crm";

/* Formularios instantáneos de Meta (Lead Ads), conexión directa con Meta:
   Meta avisa a /api/webhooks/meta-leads → se pide el lead a la Graph API → contacto y oportunidad
   en la subcuenta de la agencia (misma entrada que las landings) → tarjeta en Leads de la Oficina.
   La app y el token salen de la conexión MCP de Meta de la agencia; lo que le falte se escribe en
   Oficina → Ajustes → Formularios de Meta. Lo secreto vive en «secretos» y no vuelve al navegador. */

const GRAPH = "https://graph.facebook.com/v26.0";
const PERMISOS = ["leads_retrieval", "pages_show_list", "pages_read_engagement", "pages_manage_metadata", "pages_manage_ads"];
const SECRETO = "meta_leads";
const DIAS = 30;

type J = Record<string, any>;
export type Cfg = {
  app_id?: string; app_secret?: string; token?: string; // escritos a mano
  verify?: string; page_id?: string; page_name?: string; page_token?: string;
  firma?: string; // clave secreta de la app conectada: con ella firma Meta los avisos
  at?: string; error?: string;
};
type Cred = { token: string; secreto: string };

export async function leerCfg(acc: string): Promise<Cfg> {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'secretos' AND id = ${SECRETO}`) as Array<{ data: Cfg }>;
  return r[0]?.data || {};
}
/** Cambia solo los campos que recibe, para no pisar lo que haya guardado otra petición a la vez. */
async function guardarCfg(acc: string, c: Cfg) {
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'secretos', ${SECRETO}, ${JSON.stringify(c)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = crm_records.data || EXCLUDED.data, updated_at = now()`;
}

export class ErrorMeta extends Error {
  constructor(msg: string, public code = 0) { super(msg); this.name = "ErrorMeta"; }
}

async function graph(ruta: string, k: Cred, datos: Record<string, string> = {}, post = false): Promise<J> {
  const q = new URLSearchParams(datos);
  if (k.secreto) q.set("appsecret_proof", createHmac("sha256", k.secreto).update(k.token).digest("hex"));
  const r = await fetch(`${GRAPH}/${ruta}${post ? "" : "?" + q}`, { method: post ? "POST" : "GET", body: post ? q : undefined, headers: { Authorization: "Bearer " + k.token }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = (await r.json().catch(() => ({}))) as J;
  if (!r.ok || j.error) throw new ErrorMeta(String(j.error?.message || `Meta respondió ${r.status}.`), Number(j.error?.code || 0));
  return j;
}

/** Solo un servidor de la propia Meta: a la Graph API no puede ir la clave de otro proveedor. */
function esDeMeta(x: { url: string; auth: string }): boolean {
  try { return x.auth === "oauth" && /(^|\.)(facebook|meta)\.com$/.test(new URL(x.url).hostname); } catch { return false; }
}

/** Los tokens que se copian del panel de Meta duran un par de horas: se cambia por uno largo. Los que no caducan se quedan igual. */
async function tokenLargo(k: Cred & { app_id: string }): Promise<string> {
  const j = await graph("oauth/access_token", { token: k.token, secreto: "" }, { grant_type: "fb_exchange_token", client_id: k.app_id, client_secret: k.secreto, fb_exchange_token: k.token }).catch(() => null);
  return String(j?.access_token || k.token);
}

/** App y token. Lo escrito a mano manda; lo que falte sale de la conexión MCP de Meta de la agencia.
    El token solo vale firmado con la clave de su propia app, así que con el token de la conexión se usa también la app de la conexión, si la tiene. */
async function credencial(acc: string, c: Cfg): Promise<Cred & { app_id: string }> {
  let { app_id = "", app_secret = "", token = "" } = c;
  if (!app_id || !token) {
    const con = (await conexionesDe(acc, "agencia")).find(esDeMeta);
    const suya = con?.oauth?.manual && con.oauth.client_id && con.oauth.client_secret ? con.oauth : null;
    if (suya) { app_id = suya.client_id!; app_secret = suya.client_secret!; }
    if (con && !token) token = await tokenDe(acc, con);
  }
  if (!app_id || !app_secret) throw new ErrorMeta("Faltan el ID y la clave secreta de tu app de Meta: escríbelos en «Datos de la app de Meta».");
  if (!token) throw new ErrorMeta("Falta un token de acceso de Meta: pégalo en «Datos de la app de Meta».");
  // Sin firmar, porque con la clave de otra app Meta rechazaría la propia pregunta. Si no contesta, se sigue: los pasos siguientes ya dan su error.
  const app = await graph("app", { token, secreto: "" }).catch(() => null);
  if (app?.id && String(app.id) !== app_id) throw new ErrorMeta(`${c.token ? "El token" : "El token de tu conexión MCP de Meta"} es de otra app (${app.name || app.id}), no de la app ${app_id}. Pega en «Datos de la app de Meta» un token creado con la app ${app_id}.`);
  return { app_id, token, secreto: app_secret };
}

type Pagina = { id: string; name: string; access_token: string };
async function paginas(k: Cred): Promise<Pagina[]> {
  try {
    const j = await graph("me/accounts", k, { fields: "id,name,access_token", limit: "100" });
    return ((j.data || []) as Pagina[]).filter((p) => p.access_token);
  } catch (e) {
    // Con un token de página, «me» es la propia página y no tiene «accounts».
    const yo = await graph("me", k, { fields: "id,name,category" }).catch(() => null);
    if (yo?.category) return [{ id: String(yo.id), name: String(yo.name), access_token: k.token }];
    throw e;
  }
}

export async function estado(acc: string) {
  const c = await leerCfg(acc);
  const u = (await sql`SELECT max(created_at) AS at FROM crm_inbound_events WHERE account_id = ${acc} AND source = 'meta-leads'`) as Array<{ at: string | null }>;
  return { conectado: !!c.at, pagina: c.page_name || "", app_id: c.app_id || "", con_secreto: !!c.app_secret, con_token: !!c.token, error: c.error || "", ultimo: u[0]?.at || null };
}

/** Conecta la página: comprueba permisos, apunta los avisos de la app aquí e instala la app en la página.
    Si hay varias páginas, devuelve la lista para elegir. */
export async function conectar(acc: string, origen: string, d: { app_id?: string; app_secret?: string; token?: string; pagina?: string }): Promise<{ ok: true } | { paginas: Array<{ id: string; nombre: string }> }> {
  const c = await leerCfg(acc);
  const nuevo: Cfg = { verify: c.verify || randomBytes(24).toString("hex") };
  if (d.app_id && d.app_id !== c.app_id) { nuevo.app_id = d.app_id; nuevo.app_secret = ""; }
  if (d.app_secret) nuevo.app_secret = d.app_secret;
  if (d.token) nuevo.token = d.token;
  await guardarCfg(acc, nuevo);
  Object.assign(c, nuevo);

  const k = await credencial(acc, c);
  if (d.token) { k.token = await tokenLargo(k); await guardarCfg(acc, { token: k.token }); }
  const per = await graph("me/permissions", k).catch(() => null);
  if (per?.data?.length) {
    const dados = new Set((per.data as J[]).filter((p) => p.status === "granted").map((p) => p.permission));
    const faltan = PERMISOS.filter((p) => !dados.has(p));
    if (faltan.length) throw new ErrorMeta(`${c.token ? "Al token" : "A tu conexión MCP de Meta"} le faltan estos permisos: ${faltan.join(", ")}. Pega en «Datos de la app de Meta» un token que los tenga.`);
  }
  const L = await paginas(k);
  if (!L.length) throw new ErrorMeta("Esta cuenta de Meta no da acceso a ninguna página de Facebook.");
  const p = L.find((x) => x.id === (d.pagina || c.page_id)) || (L.length === 1 ? L[0] : undefined);
  if (!p) return { paginas: L.map((x) => ({ id: x.id, nombre: x.name })) };

  // Los avisos se configuran en la app. Meta solo admite una dirección para «page»: si ya hay otra, no se pisa.
  const app: Cred = { token: `${k.app_id}|${k.secreto}`, secreto: "" }, ruta = "/api/webhooks/meta-leads";
  const page = (((await graph(`${k.app_id}/subscriptions`, app)).data || []) as J[]).find((s) => s.object === "page");
  if (page?.callback_url && !String(page.callback_url).endsWith(ruta)) throw new ErrorMeta(`Tu app de Meta ya envía los avisos de la página a otra dirección (${new URL(page.callback_url).host}). No la he cambiado para no romper esa conexión.`);
  const campos = new Set([...((page?.fields || []) as J[]).map((f) => String(f.name || f)), "leadgen"]);
  await graph(`${k.app_id}/subscriptions`, app, { object: "page", callback_url: origen + ruta, fields: [...campos].join(","), verify_token: c.verify! }, true);

  // Y la página tiene que tener la app instalada, sin quitarle los campos que ya tuviera.
  const kp: Cred = { token: p.access_token, secreto: k.secreto };
  const mia = (((await graph(`${p.id}/subscribed_apps`, kp)).data || []) as J[]).find((a) => String(a.id) === k.app_id);
  const suyos = new Set([...((mia?.subscribed_fields || []) as string[]), "leadgen"]);
  await graph(`${p.id}/subscribed_apps`, kp, { subscribed_fields: [...suyos].join(",") }, true);

  await guardarCfg(acc, { firma: k.secreto, page_id: p.id, page_name: p.name, page_token: p.access_token, at: new Date().toISOString(), error: "" });
  return { ok: true };
}

/** Olvida el token escrito a mano: se vuelve a usar el de la conexión MCP de Meta. La app se conserva, porque esa conexión puede no tenerla. */
export async function olvidar(acc: string) {
  await guardarCfg(acc, { token: "" });
}

export function firmaValida(cuerpo: string, cabecera: string | null, secreto?: string): boolean {
  if (!secreto || !cabecera) return false;
  const a = Buffer.from(cabecera), b = Buffer.from("sha256=" + createHmac("sha256", secreto).update(cuerpo).digest("hex"));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Llama con el token de la página; si ha caducado, saca otro y lo guarda. */
async function conPagina(acc: string, c: Cfg, ruta: string, datos: Record<string, string>): Promise<J> {
  try { return await graph(ruta, { token: c.page_token!, secreto: c.firma! }, datos); }
  catch (e) {
    if ((e as ErrorMeta).code !== 190) throw e;
    const k = await credencial(acc, c);
    // Los avisos llegan firmados por la app con la que se conectó: con otra hay que conectar de nuevo, no basta con otro token.
    if (k.secreto !== c.firma) throw new ErrorMeta("El acceso a tu página de Facebook ha caducado. Pulsa «Volver a conectar» en Ajustes, Formularios de Meta.");
    const p = (await paginas(k)).find((x) => x.id === c.page_id);
    if (!p) throw e;
    c.page_token = p.access_token;
    await guardarCfg(acc, { page_token: p.access_token });
    return graph(ruta, { token: p.access_token, secreto: k.secreto }, datos);
  }
}

const BASE = "id,created_time,ad_id,form_id,field_data";
const COMPLETO = BASE + ",ad_name,adset_name,campaign_id,campaign_name";
/** Pide los leads con los nombres de campaña y anuncio; si la cuenta no puede verlos, al menos los datos de la persona. */
async function pedirLeads(acc: string, c: Cfg, ruta: string, datos: Record<string, string> = {}): Promise<J> {
  try { return await conPagina(acc, c, ruta, { ...datos, fields: COMPLETO }); }
  catch (e) {
    if (![10, 100, 200].includes((e as ErrorMeta).code)) throw e;
    console.error("meta-leads: sin campaña ni anuncio:", (e as Error).message);
    return conPagina(acc, c, ruta, { ...datos, fields: BASE });
  }
}

const txt = (v: unknown, n = 300) => String(v ?? "").trim().slice(0, n);
const NOMBRE = ["full_name", "nombre_completo", "nombre"], EMAIL = ["email", "work_email", "correo_electrónico"];
const TEL = ["phone_number", "work_phone_number", "número_de_teléfono", "teléfono"];
const EMPRESA = ["company_name"], WEB = ["website", "web"];

/** Separa los datos de contacto de las preguntas propias del formulario, con el texto que vio la persona. */
export function leerCampos(lead: J, form: J | null) {
  const v: Record<string, string> = {};
  for (const f of (lead.field_data || []) as J[]) v[String(f.name)] = ((f.values || []) as unknown[]).map(String).join(", ");
  const toma = (ks: string[]) => { for (const k of ks) if (v[k]) return v[k]; return ""; };
  const nombre = toma(NOMBRE) || [v.first_name, v.last_name].filter(Boolean).join(" ");
  const usados = new Set([...NOMBRE, ...EMAIL, ...TEL, ...EMPRESA, ...WEB, "first_name", "last_name"]);
  const respuestas: Record<string, string> = {};
  for (const [k, val] of Object.entries(v)) {
    if (usados.has(k) || !val) continue;
    const q = ((form?.questions || []) as J[]).find((x) => x.key === k);
    const op = ((q?.options || []) as J[]).find((o) => o.key === val);
    const legible = (s: string) => { const t = s.replace(/_/g, " ").trim(); return t.replace(/\p{L}/u, (x) => x.toUpperCase()); };
    respuestas[txt(q?.label || legible(k), 200)] = txt(op?.value || (/\s/.test(val) ? val : legible(val)), 500);
  }
  const email = toma(EMAIL);
  return { nombre: txt(nombre, 120), email: txt(email, 160), tel: txt(toma(TEL), 40), empresa: txt(toma(EMPRESA), 160), web: txt(toma(WEB), 200), respuestas };
}

const evento = (leadId: string) => "meta-" + leadId;

/** Guarda un lead ya leído de Meta en el CRM y en la Oficina. Repetirlo no duplica nada. */
async function entrar(acc: string, lead: J, form: J | null): Promise<void> {
  const leadId = String(lead.id), d = leerCampos(lead, form);
  const ori = {
    id: leadId, campana: txt(lead.campaign_name), conjunto: txt(lead.adset_name), anuncio: txt(lead.ad_name),
    campanaId: txt(lead.campaign_id, 40), anuncioId: txt(lead.ad_id, 40), formulario: txt(form?.name), formularioId: txt(lead.form_id, 40),
  };
  const fecha = Date.parse(String(lead.created_time || ""));
  const creado = new Date(Number.isNaN(fecha) ? Date.now() : fecha).toISOString();
  const { id, contacto } = await guardarLead(acc, {
    ...d, sub: SUB_AGENCIA, landing: "", cita: "", notas: "", fuente: "Meta Ads", etiquetas: ["Formulario de Meta"], creado,
    extra: { metaLead: ori, ...(ori.campana ? { campana: ori.campana } : {}) },
  }, "c-meta-" + leadId);

  // La tarjeta de Leads de la Oficina: la misma persona no sale dos veces y se respeta su columna.
  const pid = String(contacto.oficinaLead || id);
  const prev = ((await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_prospectos' AND id = ${pid}`) as Array<{ data: J }>)[0]?.data;
  const nuevas = Object.entries(d.respuestas);
  const reabrir = prev?.est === "descartado";
  const tarjeta = prev
    ? { ...prev, est: reabrir ? "nuevo" : prev.est, tel: prev.tel || d.tel, email: prev.email || d.email, resp: [...((prev.resp || []) as string[][]).filter((r) => !(r[0] in d.respuestas)), ...nuevas], ori }
    : { n: contacto.nombre, neg: contacto.empresa, web: contacto.web, email: contacto.email, tel: contacto.tel, land: LAND_META, resp: Object.entries(contacto.respuestas), cita: contacto.cita, est: "nuevo", at: creado, ori };
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'of_prospectos', ${pid}, ${JSON.stringify(tarjeta)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
  if (reabrir) await sql`UPDATE crm_records SET data = data || '{"etapa":"Lead"}'::jsonb, updated_at = now()
    WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${id} AND data->>'etapa' = 'Perdido'`;

  // Al final: si algo de arriba falla, Meta reintenta y se vuelve a guardar entero.
  await sql`INSERT INTO crm_inbound_events (id, account_id, source, payload)
    VALUES (${evento(leadId)}, ${acc}, 'meta-leads', ${JSON.stringify(lead)}::jsonb) ON CONFLICT (id) DO NOTHING`;
}

/** Si algo falla se apunta, para avisar en la Oficina; con el siguiente lead que entra bien, se borra. */
async function apuntando<T>(acc: string, c: Cfg, f: () => Promise<T>): Promise<T> {
  try {
    const r = await f();
    if (c.error) await guardarCfg(acc, { error: "" });
    return r;
  } catch (e) {
    await guardarCfg(acc, { error: (e as Error).message.slice(0, 300) }).catch(() => null);
    throw e;
  }
}

/** Aviso de Meta, ya con la firma comprobada. Lanza un error si algún lead no se ha podido guardar. */
export async function recibir(acc: string, c: Cfg, aviso: J): Promise<number> {
  const ids = ((aviso.entry || []) as J[]).flatMap((e) => (e.changes || []) as J[])
    .filter((ch) => ch.field === "leadgen" && String(ch.value?.page_id) === c.page_id && /^\d+$/.test(String(ch.value?.leadgen_id)))
    .map((ch) => String(ch.value.leadgen_id));
  if (!ids.length) return 0;
  return apuntando(acc, c, async () => {
    let n = 0, fallo: Error | null = null;
    for (const id of ids) try {
      if (((await sql`SELECT 1 FROM crm_inbound_events WHERE account_id = ${acc} AND id = ${evento(id)}`) as unknown[]).length) continue;
      const lead = await pedirLeads(acc, c, id);
      const form = lead.form_id ? await conPagina(acc, c, String(lead.form_id), { fields: "id,name,questions" }).catch(() => null) : null;
      await entrar(acc, lead, form);
      n++;
    } catch (e) {
      // Un lead que falla no frena a los demás del mismo aviso. Al final se avisa del error, para que Meta reintente y se vea en la Oficina.
      console.error("meta-leads", id, (e as Error).message);
      fallo = e as Error;
    }
    if (fallo) throw fallo;
    return n;
  });
}

/** Trae los leads de los últimos 30 días que no hayan entrado (por ejemplo, los de antes de conectar). */
export async function buscar(acc: string): Promise<number> {
  const c = await leerCfg(acc);
  if (!c.at) throw new ErrorMeta("Primero conecta los formularios de Meta.");
  const desde = Date.now() - DIAS * 864e5;
  return apuntando(acc, c, async () => {
    const vistos = new Set(((await sql`SELECT id FROM crm_inbound_events WHERE account_id = ${acc} AND source = 'meta-leads'`) as Array<{ id: string }>).map((r) => r.id));
    const forms = await conPagina(acc, c, `${c.page_id}/leadgen_forms`, { fields: "id,name,questions", limit: "100" });
    let n = 0;
    for (const f of (forms.data || []) as J[]) {
      let after = "";
      for (let pag = 0; pag < 10; pag++) {
        const r = await pedirLeads(acc, c, `${f.id}/leads`, { limit: "100", ...(after ? { after } : {}) });
        const L = ((r.data || []) as J[]).filter((l) => Date.parse(l.created_time) >= desde);
        for (const l of L) if (!vistos.has(evento(String(l.id)))) { await entrar(acc, { form_id: f.id, ...l }, f); n++; }
        after = r.paging?.next ? String(r.paging.cursors?.after || "") : "";
        if (!after || L.length < (r.data || []).length) break; // van del más nuevo al más antiguo
      }
    }
    return n;
  });
}
