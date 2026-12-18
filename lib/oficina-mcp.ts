import { sql } from "./db";
import { DEFAULT_ACCOUNT_ID, uid } from "./account";

/* Herramientas MCP que usa la Oficina (artefacto de claude.ai) y las tareas
   programadas de Claude. Todo corre con la suscripción de Claude de Alba:
   aquí no se llama a ningún modelo, solo se leen y guardan datos del CRM. */

const ACC = () => DEFAULT_ACCOUNT_ID;
type Doc = Record<string, unknown>;

// Colecciones que se pueden leer y las que se pueden escribir desde Claude.
const READ = new Set([
  "subcuentas", "contactos", "oportunidades", "citas", "tareas", "facturas", "productos",
  "suscripciones", "resenas", "campanasAds", "memorias", "agtareas",
  "pclientes", "ptareas", "pavisos", "previsiones", "oficina",
]);
const WRITE = new Set(["contactos", "oportunidades", "citas", "tareas", "memorias", "agtareas", "pclientes", "ptareas", "pavisos", "oficina"]);
const DELETE = new Set(["contactos", "oportunidades", "oficina", "ptareas", "pavisos"]);

async function all(col: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = ${col} ORDER BY updated_at DESC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}
async function put(col: string, id: string, data: Doc) {
  const body = { ...data, id };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${ACC()}, ${col}, ${id}, ${JSON.stringify(body)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}
async function del(col: string, id: string) {
  await sql`DELETE FROM crm_records WHERE account_id = ${ACC()} AND collection = ${col} AND id = ${id}`;
}

const day = (s: unknown) => String(s || "").slice(0, 10);
const inRange = (s: unknown, desde?: string, hasta?: string) => {
  const d = day(s);
  if (!d) return false;
  if (desde && d < desde) return false;
  if (hasta && d > hasta) return false;
  return true;
};
const norm = (s: unknown) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function findSub(cliente?: string, clienteId?: string): Promise<Doc | null> {
  const subs = await all("subcuentas");
  const id = String(clienteId || "");
  return (
    subs.find((s) => s.id === id || s.id === "s-" + id || s.oficina === id) ||
    subs.find((s) => cliente && norm(s.nombre) === norm(cliente)) ||
    subs.find((s) => cliente && norm(s.nombre).includes(norm(cliente).split(" ")[0])) ||
    null
  );
}

const GANADO = /ganad|cliente|cerrad|firmad/i;
const PROPUESTA = /propuesta|presupuesto|negociaci/i;
const CUALIF = /cualificad|contactad|cita|visita|propuesta|negociaci|ganad|cliente/i;

export const TOOLS = [
  {
    name: "get_leads",
    description:
      "Leads nuevos que han llegado por los formularios de las landings de Mrs. Pink (El Desayuno y el resto). Devuelve nombre, contacto, web, landing de origen, respuestas del formulario y hora de la llamada.",
    inputSchema: {
      type: "object",
      properties: {
        desde: { type: "string", description: "Fecha AAAA-MM-DD. Por defecto, últimos 30 días." },
        fuente: { type: "string", description: "«web» para solo los de formularios (por defecto)." },
      },
    },
  },
  {
    name: "get_client_metrics",
    description:
      "KPIs de un cliente leídos de su subcuenta del CRM en un periodo: leads, leads cualificados, citas, propuestas, clientes, ingresos e inversión si está registrada.",
    inputSchema: {
      type: "object",
      properties: {
        cliente: { type: "string" },
        cliente_id: { type: "string" },
        desde: { type: "string" },
        hasta: { type: "string" },
      },
    },
  },
  {
    name: "list_records",
    description:
      "Lista documentos de una colección del CRM. Colecciones: " + [...READ].join(", ") + ". «oficina» guarda lo de la Oficina (tareas, chat, facturas, presupuestos) con el campo «tipo».",
    inputSchema: {
      type: "object",
      properties: {
        coleccion: { type: "string" },
        sub: { type: "string", description: "Filtra por subcuenta (campo sub)." },
        tipo: { type: "string", description: "Filtra por el campo tipo (en «oficina»)." },
        limite: { type: "number" },
      },
      required: ["coleccion"],
    },
  },
  {
    name: "get_record",
    description: "Un documento por su id.",
    inputSchema: { type: "object", properties: { coleccion: { type: "string" }, id: { type: "string" } }, required: ["coleccion", "id"] },
  },
  {
    name: "save_record",
    description:
      "Crea o reemplaza un documento. Colecciones con escritura: " + [...WRITE].join(", ") + ". Sin id se crea uno nuevo.",
    inputSchema: {
      type: "object",
      properties: { coleccion: { type: "string" }, id: { type: "string" }, datos: { type: "object" } },
      required: ["coleccion", "datos"],
    },
  },
  {
    name: "delete_record",
    description: "Borra un documento (por ejemplo, un lead descartado). Colecciones: " + [...DELETE].join(", ") + ".",
    inputSchema: { type: "object", properties: { coleccion: { type: "string" }, id: { type: "string" } }, required: ["coleccion", "id"] },
  },
];

export async function callTool(name: string, a: Record<string, unknown>): Promise<unknown> {
  if (name === "get_leads") {
    const desde = String(a.desde || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
    const soloWeb = String(a.fuente || "web") === "web";
    const cs = await all("contactos");
    const leads = cs
      .filter((c) => !c.ejemplo && inRange(c.creado, desde))
      .filter((c) => !soloWeb || c.landing || /formulario|desayuno|web|landing/i.test(String(c.fuente || "")))
      .map((c) => ({
        id: c.id, nombre: c.nombre, email: c.email, tel: c.tel, empresa: c.empresa, web: c.web || "",
        landing: c.landing || "", respuestas: c.respuestas || {}, cita: c.cita || "", creado: c.creado, sub: c.sub,
      }));
    return { leads };
  }

  if (name === "get_client_metrics") {
    const sub = await findSub(a.cliente as string, a.cliente_id as string);
    if (!sub) return { error: "No encuentro la subcuenta de ese cliente en el CRM.", leads: null };
    const desde = a.desde ? String(a.desde) : undefined, hasta = a.hasta ? String(a.hasta) : undefined;
    const S = String(sub.id);
    const [cs, ops, cis, fas, ads] = await Promise.all([all("contactos"), all("oportunidades"), all("citas"), all("facturas"), all("campanasAds")]);
    const leads = cs.filter((c) => c.sub === S && inRange(c.creado, desde, hasta));
    const opsS = ops.filter((o) => o.sub === S);
    const opsP = opsS.filter((o) => inRange(o.actualizado || o.creado, desde, hasta));
    const leadIds = new Set(leads.map((c) => c.id));
    const cualif = new Set(opsS.filter((o) => leadIds.has(o.contactoId) && CUALIF.test(String(o.etapa || ""))).map((o) => o.contactoId));
    leads.filter((c) => Array.isArray(c.etiquetas) && (c.etiquetas as string[]).some((e) => /cualificad/i.test(e))).forEach((c) => cualif.add(c.id));
    const citas = cis.filter((c) => c.sub === S && inRange(c.inicio, desde, hasta) && c.estado !== "cancelada").length;
    const ingresos = fas.filter((f) => f.sub === S && f.estado === "pagada" && inRange(f.pagada || f.emitida, desde, hasta)).reduce((s, f) => s + (Number(f.importe) || 0), 0);
    const inv = ads.filter((c) => c.sub === S).reduce((s, c) => s + (Number((c as Doc).gastado) || 0), 0);
    return {
      subcuenta: sub.nombre, periodo: { desde: desde || null, hasta: hasta || null },
      leads: leads.length, leads_cualificados: cualif.size, citas,
      propuestas: opsP.filter((o) => PROPUESTA.test(String(o.etapa || ""))).length,
      clientes: opsP.filter((o) => GANADO.test(String(o.etapa || ""))).length,
      ingresos, inversion: inv || null, seguidores: null, alcance: null, valoracion: null, visitas_web: null,
    };
  }

  const col = String(a.coleccion || "");
  if (name === "list_records") {
    if (!READ.has(col)) throw new Error("Colección no permitida: " + col);
    let docs = await all(col);
    if (a.sub) docs = docs.filter((d) => d.sub === a.sub);
    if (a.tipo) docs = docs.filter((d) => d.tipo === a.tipo);
    const lim = Math.min(500, Math.max(1, Number(a.limite) || 200));
    return { total: docs.length, docs: docs.slice(0, lim) };
  }
  if (name === "get_record") {
    if (!READ.has(col)) throw new Error("Colección no permitida: " + col);
    const id = String(a.id || "");
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = ${col} AND id = ${id}`) as Array<{ data: Doc }>;
    return rows[0] ? rows[0].data : null;
  }
  if (name === "save_record") {
    if (!WRITE.has(col)) throw new Error("No se puede escribir en: " + col);
    const datos = (a.datos && typeof a.datos === "object" ? a.datos : {}) as Doc;
    const id = String(a.id || datos.id || uid(col.slice(0, 3)));
    if (JSON.stringify(datos).length > 400_000) throw new Error("Documento demasiado grande.");
    await put(col, id, { ...datos, actualizado: new Date().toISOString() });
    return { ok: true, id };
  }
  if (name === "delete_record") {
    if (!DELETE.has(col)) throw new Error("No se puede borrar en: " + col);
    await del(col, String(a.id || ""));
    return { ok: true };
  }
  throw new Error("Herramienta desconocida: " + name);
}
