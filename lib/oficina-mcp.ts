import { sql } from "./db";
import { DEFAULT_ACCOUNT_ID, uid } from "./account";
import { findSub, metricasSubcuenta } from "./crm-metrics";
import { ahora } from "./plataforma";
import { SUB_AGENCIA } from "./leads-crm";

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

const AREAS_OF = ["Estrategia", "Ventas", "Legal", "Datos", "Diseño", "CM", "Copywriting", "Ads", "CRM", "Web", "SEO y reputación"];
const CLIENTES_BASE: Record<string, string> = { nuc: "NUC components", ohana: "Ohana Diving" };
const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);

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
    name: "get_revisiones",
    description:
      "Comentarios de clientes en sus entregables (previsiones) que todavía no se han respondido: el último comentario es del cliente. Para dar seguimiento a lo que hay que contestar en el portal.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "save_revision",
    description:
      "Responde a un entregable del portal (previsiones): añade un comentario de la agente y, si procede, marca que hay una nueva versión (vuelve a pedir aprobación).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Id del entregable (previsiones)." },
        texto: { type: "string" },
        de: { type: "string", description: "Quién firma el comentario, por ejemplo el nombre de la agente. Por defecto «Mrs. Pink»." },
        nueva_version: { type: "boolean", description: "Si hay una nueva versión que el cliente debe volver a revisar." },
      },
      required: ["id", "texto"],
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
  {
    name: "oficina_clientes",
    description: "Clientes de la Oficina (id y nombre), para saber a qué cliente pertenece una reunión.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "oficina_minutas",
    description: "Ids de las reuniones de Claude que ya están en la Oficina (id = project_uuid de Claude Meetings) con su fecha. Úsalo para no importar dos veces la misma sesión.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "guardar_minuta",
    description:
      "Guarda en la Oficina la minuta de una reunión de Claude Meetings. La Oficina la muestra en Reuniones y en el cliente, y convierte cada acuerdo nuestro en una tarea para la agente del área. Si ya existe con ese id, se reemplaza.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "project_uuid de la reunión en Claude Meetings." },
        cli: { type: "string", description: "Id del cliente (de oficina_clientes)." },
        titulo: { type: "string" },
        fecha: { type: "string", description: "Fecha y hora de Madrid, «AAAA-MM-DD HH:MM»." },
        resumen: { type: "string", description: "3 a 5 frases." },
        decisiones: { type: "array", items: { type: "string" } },
        nuestras: {
          type: "array",
          description: "Lo que tiene que hacer la agencia: una tarea concreta por acuerdo.",
          items: { type: "object", properties: { que: { type: "string" }, area: { type: "string", enum: AREAS_OF }, alba: { type: "boolean", description: "true si lo tiene que hacer Alba en persona (llamar, enviar, dar accesos)." } }, required: ["que", "area"] },
        },
        cliente: { type: "array", description: "Lo que tiene que hacer el cliente.", items: { type: "object", properties: { quien: { type: "string" }, que: { type: "string" } }, required: ["que"] } },
      },
      required: ["id", "cli", "titulo", "fecha", "resumen"],
    },
  },
];

export async function callTool(name: string, a: Record<string, unknown>): Promise<unknown> {
  if (name === "oficina_clientes") {
    const extra = await all("of_clientes");
    const out: Record<string, string> = { ...CLIENTES_BASE };
    for (const d of extra) {
      const id = String(d.id || ""), base = d.base as Doc | undefined;
      if (base && typeof base.name === "string") out[id] = base.name;
    }
    return { clientes: Object.entries(out).map(([id, nombre]) => ({ id, nombre })) };
  }
  if (name === "oficina_minutas") {
    const ms = await all("of_minutas");
    return { minutas: ms.map((m) => ({ id: m.id, cli: m.cli, titulo: m.t, fecha: m.w })) };
  }
  if (name === "guardar_minuta") {
    const id = str(a.id, 120);
    if (!/^[\w.:-]{1,120}$/.test(id)) throw new Error("Id no válido.");
    const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Doc[];
    const doc = {
      cli: str(a.cli, 40), t: str(a.titulo, 120) || "Reunión", w: str(a.fecha, 16), l: "Google Meet · minuta de Claude",
      res: str(a.resumen, 2000),
      dec: arr(a.decisiones).slice(0, 10).map((x) => str(x, 300)),
      ac: arr(a.nuestras).slice(0, 12).map((x) => ({ que: str(x.que, 220), area: AREAS_OF.includes(String(x.area)) ? String(x.area) : "Estrategia", alba: !!x.alba })).filter((x) => x.que),
      ellos: arr(a.cliente).slice(0, 10).map((x) => ({ quien: str(x.quien, 60), que: str(x.que, 220) })).filter((x) => x.que),
      src: "meetings", importada: new Date().toISOString(),
    };
    if (!/^\d{4}-\d{2}-\d{2}/.test(doc.w)) throw new Error("Fecha no válida: usa AAAA-MM-DD HH:MM.");
    await put("of_minutas", id, doc);
    return { ok: true, id, tareas: doc.ac.length };
  }
  if (name === "get_leads") {
    const desde = String(a.desde || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
    const soloWeb = String(a.fuente || "web") === "web";
    const cs = await all("contactos");
    const leads = cs
      .filter((c) => !c.ejemplo && inRange(c.creado, desde))
      .filter((c) => !soloWeb || c.landing || /formulario|desayuno|web|landing/i.test(String(c.fuente || "")) || (c.sub === SUB_AGENCIA && /meta ads/i.test(String(c.fuente || ""))))
      .map((c) => ({
        id: c.id, nombre: c.nombre, email: c.email, tel: c.tel, empresa: c.empresa, web: c.web || "",
        landing: c.landing || "", respuestas: c.respuestas || {}, cita: c.cita || "", creado: c.creado, sub: c.sub,
      }));
    return { leads };
  }

  if (name === "get_client_metrics") {
    const sub = await findSub(ACC(), a.cliente as string, a.cliente_id as string);
    if (!sub) return { error: "No encuentro la subcuenta de ese cliente en el CRM.", leads: null };
    const desde = a.desde ? String(a.desde) : undefined, hasta = a.hasta ? String(a.hasta) : undefined;
    return { ...(await metricasSubcuenta(ACC(), sub, desde, hasta)), seguidores: null, alcance: null, valoracion: null, visitas_web: null };
  }

  if (name === "get_revisiones") {
    const [revs, clientes] = await Promise.all([all("previsiones"), all("pclientes")]);
    const pendientes = revs
      .map((r) => {
        const coms = Array.isArray(r.coms) ? (r.coms as Doc[]) : [];
        const ultimo = coms[coms.length - 1];
        if (!ultimo || !String(ultimo.w || "").startsWith("Equipo ")) return null;
        const cliente = clientes.find((c) => Array.isArray(c.entregables) && (c.entregables as Doc[]).some((e) => e.id === r.id));
        const entregable = cliente ? (cliente.entregables as Doc[]).find((e) => e.id === r.id) : null;
        return {
          id: r.id,
          cliente: cliente ? cliente.name : null,
          cliente_id: cliente ? cliente.id : null,
          entregable: entregable ? entregable.t : null,
          estado: r.estado || null,
          comentario: ultimo.x,
          de: ultimo.w,
          cuando: ultimo.h,
        };
      })
      .filter(Boolean);
    return { total: pendientes.length, pendientes };
  }
  if (name === "save_revision") {
    const id = String(a.id || "");
    if (!id) throw new Error("Falta el id del entregable (previsiones).");
    const texto = String(a.texto || "").trim();
    if (!texto) throw new Error("Falta el texto de la respuesta.");
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = 'previsiones' AND id = ${id}`) as Array<{ data: Doc }>;
    const doc = (rows[0]?.data || { id, coms: [] }) as Doc & { coms?: Doc[] };
    const coms = Array.isArray(doc.coms) ? doc.coms : (doc.coms = []);
    coms.push({ w: String(a.de || "Mrs. Pink"), x: texto, h: ahora(), tab: Number.isInteger(a.tab) ? a.tab : 0, sc: null });
    if (a.nueva_version) doc.estado = null;
    await put("previsiones", id, doc);
    return { ok: true, id };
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
