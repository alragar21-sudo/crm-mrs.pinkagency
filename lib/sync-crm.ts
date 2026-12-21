import { sql } from "./db";
import { uid } from "./account";
import { setDoc } from "./records";
import { conexionesDe, llamarHerramienta } from "./mcp-remoto";
import { SUB_AGENCIA } from "./leads-crm";

/* Sincroniza lo que se configura de un cliente en la Oficina con su subcuenta del CRM:
   datos (nombre, sector, email) y conexiones MCP (Meta y Google aparecen en Integraciones del CRM;
   el resto queda en la lista «mcp» de la subcuenta). */

type Doc = Record<string, any>;
const get = async (acc: string, col: string, id: string) =>
  ((await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = ${col} AND id = ${id}`) as Array<{ data: Doc }>)[0]?.data || null;

export async function subcuentas(acc: string) {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'subcuentas' ORDER BY id`) as Array<{ data: Doc }>;
  return r.map((x) => ({ id: x.data.id, nombre: x.data.nombre, interna: !!x.data.interna }));
}

export async function crearSubcuenta(acc: string, d: { nombre: string; sector?: string; email?: string }) {
  const id = uid("s");
  await setDoc(acc, "subcuentas", id, {
    nombre: d.nombre, sector: d.sector || "", email: d.email || "", interna: false, creada: new Date().toISOString(),
    etapas: ["Nuevo", "Contactado", "Cita", "Propuesta", "Ganado", "Perdido"],
  });
  return id;
}

const plataforma = (n: string, url: string) => {
  const x = (n + " " + url).toLowerCase();
  return /facebook|meta|instagram/.test(x) ? "meta" : /google ads|googleads|adwords/.test(x) ? "google" : "";
};

export async function sincronizarCliente(acc: string, cli: string): Promise<{ ok: boolean; sub?: string; motivo?: string }> {
  const agencia = cli === "agencia";
  const c = agencia ? { sub: SUB_AGENCIA } as Doc : await get(acc, "of_clientes", cli);
  const sub = c?.sub ? String(c.sub) : "";
  if (!sub) return { ok: false, motivo: "sin_subcuenta" };
  const s = await get(acc, "subcuentas", sub);
  if (!s) return { ok: false, motivo: "subcuenta_no_existe" };
  // Datos del cliente → subcuenta
  const base = (c.base || {}) as Doc;
  const nombre = c.name || base.name || s.nombre;
  if (!agencia) await setDoc(acc, "subcuentas", sub, { ...s, nombre, sector: c.sector || s.sector || "", email: c.email || s.email || "", telefono: c.tel || s.telefono || "", web: c.web || s.web || "", clienteOficina: cli });
  // Conexiones MCP → integraciones de la subcuenta
  const cons = await conexionesDe(acc, cli);
  const ig = (await get(acc, "integraciones", sub)) || { sub };
  const lista: Doc[] = [];
  for (const k of ["meta", "google"]) if (ig[k]?.mcp?.oficina) { ig[k] = { ...ig[k] }; delete ig[k].mcp; }
  for (const x of cons) {
    const meta = (await get(acc, "of_conexiones", x.id)) || {};
    const st = String(meta.st || "");
    const item = { nombre: x.n, url: x.url, herramientas: (x.tools || []).length, estado: st === "ok" ? "conectada" : st === "auth" ? "pendiente" : "error", oficina: x.id };
    lista.push(item);
    const k = plataforma(x.n, x.url);
    if (k) {
      const cuenta = k === "meta" && st === "ok" ? await cuentaMeta(acc, x, nombre).catch(() => null) : null;
      ig[k] = { ...(ig[k] || {}), estado: st === "ok" ? "conectada" : ig[k]?.estado || "desconectada", cuentaNombre: cuenta?.nombre || ig[k]?.cuentaNombre || nombre, cuentaId: cuenta?.id || ig[k]?.cuentaId || "", mcp: item, ultimaSync: new Date().toISOString() };
    }
  }
  ig.mcp = lista;
  ig.sub = sub;
  await setDoc(acc, "integraciones", sub, ig);
  return { ok: true, sub };
}

/* La cuenta publicitaria de Meta que encaja con el nombre de la subcuenta (o la primera activa). Solo lectura. */
async function cuentaMeta(acc: string, con: Parameters<typeof llamarHerramienta>[1], nombre: string): Promise<{ id: string; nombre: string } | null> {
  const t = await llamarHerramienta(acc, con, "ads_get_ad_accounts", {});
  const ids = [...new Set([...t.matchAll(/(?:act_|"(?:account_)?id"\s*:\s*"?)(\d{6,})/g)].map((m) => "act_" + m[1]))];
  if (!ids.length) return null;
  let lista: Array<{ id: string; nombre: string }> = [];
  try {
    const j = JSON.parse(t);
    const arr = (Array.isArray(j) ? j : j.data || j.ad_accounts || j.accounts || j.result || []) as Doc[];
    lista = arr.map((a) => ({ id: String(a.id || a.account_id || ""), nombre: String(a.name || "") })).filter((a) => a.id);
    lista = lista.map((a) => ({ ...a, id: a.id.startsWith("act_") ? a.id : "act_" + a.id }));
  } catch { /* texto: nos quedamos con los ids */ }
  if (!lista.length) lista = ids.map((id) => ({ id, nombre: "" }));
  const n = nombre.toLowerCase().replace(/[^a-z]/g, "");
  return lista.find((a) => a.nombre && a.nombre.toLowerCase().replace(/[^a-z]/g, "").includes(n.slice(0, 7))) || lista[0];
}
