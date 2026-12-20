import { sql } from "./db";
import { DEFAULT_ACCOUNT_ID, uid } from "./account";
import { findSub, metricasSubcuenta } from "./crm-metrics";
import { ahora, getDoc, notificarCliente } from "./plataforma";

/* Herramientas MCP que usa la Oficina (artefacto de claude.ai) y las tareas
   programadas de Claude. Todo corre con la suscripción de Claude de Alba:
   aquí no se llama a ningún modelo, solo se leen y guardan datos del CRM. */

const ACC = () => DEFAULT_ACCOUNT_ID;
type Doc = Record<string, unknown>;

// Colecciones que se pueden leer y las que se pueden escribir desde Claude.
const READ = new Set([
  "subcuentas", "contactos", "oportunidades", "citas", "tareas", "facturas", "productos",
  "suscripciones", "resenas", "campanasAds", "memorias", "agtareas", "pendientes", "presupuestos", "entregables", "estrategias", "mensajes",
  "pclientes", "ptareas", "pavisos", "previsiones", "oficina",
]);
const WRITE = new Set(["contactos", "oportunidades", "citas", "tareas", "memorias", "agtareas", "pendientes", "presupuestos", "entregables", "estrategias", "mensajes", "pclientes", "ptareas", "pavisos", "oficina"]);
const DELETE = new Set(["contactos", "oportunidades", "oficina", "ptareas", "pavisos", "pendientes", "presupuestos", "entregables", "estrategias"]);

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
    name: "get_presupuestos",
    description:
      "Presupuestos y propuestas de un cliente: estado (enviado, cambios, aceptado, rechazado), versión y comentarios. Para ver si hay que preparar cambios o si ya han aceptado.",
    inputSchema: {
      type: "object",
      properties: { cliente: { type: "string" }, cliente_id: { type: "string" } },
    },
  },
  {
    name: "save_presupuesto",
    description:
      "Publica un presupuesto o propuesta en el portal del cliente, con el documento completo en el campo D (mismo formato que DSCHEMA: tipo, ref, cliente, para, titulo, intro, cifras, fecha, valido, precios, secciones). Sin id, crea uno nuevo; con id de uno existente, sube la versión y vuelve a ponerlo en «enviado».",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Id del presupuesto, para publicar una versión nueva de uno que ya existe." },
        cliente: { type: "string" },
        cliente_id: { type: "string" },
        tipo: { type: "string", description: "«Presupuesto» o «Propuesta»." },
        ref: { type: "string" },
        D: { type: "object", description: "El documento completo, formato DSCHEMA." },
      },
      required: ["cliente_id", "D"],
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
      "Prepara la respuesta de la agente a un comentario de un entregable del portal (previsiones). NO la publica: queda como borrador sin aprobar hasta que Alba la revise y uses aprobar_revision. El cliente no ve nada todavía.",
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
    name: "aprobar_revision",
    description:
      "Publica el borrador de save_revision para que el cliente lo vea de verdad. Úsala solo después de que Alba haya dicho que sí: nunca publiques sola, sin que ella lo apruebe.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Id del entregable (previsiones) con un borrador pendiente." } },
      required: ["id"],
    },
  },
  {
    name: "get_mensajes",
    description: "El hilo de mensajes con un cliente (mensajería con la agencia), incluidos los borradores sin enviar.",
    inputSchema: {
      type: "object",
      properties: { cliente: { type: "string" }, cliente_id: { type: "string" } },
      required: ["cliente_id"],
    },
  },
  {
    name: "save_borrador_mensaje",
    description: "Prepara la respuesta de la agente a un mensaje del cliente. NO lo envía: Alba tiene que usar enviar_mensaje para mandarlo de verdad.",
    inputSchema: {
      type: "object",
      properties: { cliente: { type: "string" }, cliente_id: { type: "string" }, texto: { type: "string" } },
      required: ["cliente_id", "texto"],
    },
  },
  {
    name: "enviar_mensaje",
    description: "Envía al cliente el último borrador preparado con save_borrador_mensaje. Solo después de que Alba lo haya aprobado.",
    inputSchema: {
      type: "object",
      properties: { cliente: { type: "string" }, cliente_id: { type: "string" } },
      required: ["cliente_id"],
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
    const sub = await findSub(ACC(), a.cliente as string, a.cliente_id as string);
    if (!sub) return { error: "No encuentro la subcuenta de ese cliente en el CRM.", leads: null };
    const desde = a.desde ? String(a.desde) : undefined, hasta = a.hasta ? String(a.hasta) : undefined;
    return { ...(await metricasSubcuenta(ACC(), sub, desde, hasta)), seguidores: null, alcance: null, valoracion: null, visitas_web: null };
  }

  if (name === "get_presupuestos") {
    const sub = await findSub(ACC(), a.cliente as string, a.cliente_id as string);
    if (!sub) return { error: "No encuentro la subcuenta de ese cliente en el CRM.", presupuestos: null };
    const docs = (await all("presupuestos")).filter((p) => p.sub === sub.id);
    return { subcuenta: sub.nombre, presupuestos: docs };
  }
  if (name === "save_presupuesto") {
    const sub = await findSub(ACC(), a.cliente as string, a.cliente_id as string);
    if (!sub) throw new Error("No encuentro la subcuenta de ese cliente en el CRM.");
    const D = a.D && typeof a.D === "object" ? a.D : null;
    if (!D) throw new Error("Falta el documento (D).");
    const id = String(a.id || uid("pr"));
    const existing = id ? ((await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = 'presupuestos' AND id = ${id}`) as Array<{ data: Doc }>)[0]?.data : null;
    const version = existing ? (Number(existing.version) || 1) + 1 : 1;
    const doc = {
      id, sub: sub.id, tipo: String(a.tipo || existing?.tipo || "Presupuesto"), ref: String(a.ref || existing?.ref || ""),
      D, estado: "enviado", version, comentarios: existing?.comentarios || [],
      aceptacion: existing && existing.estado === "aceptado" ? existing.aceptacion : null,
      creado: existing?.creado || new Date().toISOString(), actualizado: new Date().toISOString(),
    };
    await put("presupuestos", id, doc);
    const clienteId = String(a.cliente_id || a.cliente || "");
    const pcliente = clienteId ? await getDoc(ACC(), "pclientes", clienteId) : null;
    if (pcliente) {
      await notificarCliente(
        ACC(),
        pcliente,
        "presupuesto",
        `<p>Tenéis un nuevo ${String(doc.tipo).toLowerCase()}${doc.ref ? " (" + doc.ref + ")" : ""} para revisar.</p>`,
      );
    }
    return { ok: true, id, version };
  }
  if (name === "get_revisiones") {
    const [revs, clientes] = await Promise.all([all("previsiones"), all("pclientes")]);
    const entregableDe = (id: string) => {
      const cliente = clientes.find((c) => Array.isArray(c.entregables) && (c.entregables as Doc[]).some((e) => e.id === id));
      const entregable = cliente ? (cliente.entregables as Doc[]).find((e) => e.id === id) : null;
      return { cliente: cliente ? cliente.name : null, cliente_id: cliente ? cliente.id : null, entregable: entregable ? entregable.t : null };
    };
    const pendientes = revs
      .map((r) => {
        const coms = Array.isArray(r.coms) ? (r.coms as Doc[]) : [];
        const ultimo = coms[coms.length - 1];
        if (!ultimo || !String(ultimo.w || "").startsWith("Equipo ")) return null;
        return { id: r.id, ...entregableDe(String(r.id)), estado: r.estado || null, comentario: ultimo.x, de: ultimo.w, cuando: ultimo.h };
      })
      .filter(Boolean);
    const borradores = revs
      .filter((r) => r.borrador)
      .map((r) => ({ id: r.id, ...entregableDe(String(r.id)), borrador: r.borrador }));
    return { total: pendientes.length, pendientes, borradores_sin_aprobar: borradores };
  }
  if (name === "save_revision") {
    const id = String(a.id || "");
    if (!id) throw new Error("Falta el id del entregable (previsiones).");
    const texto = String(a.texto || "").trim();
    if (!texto) throw new Error("Falta el texto de la respuesta.");
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = 'previsiones' AND id = ${id}`) as Array<{ data: Doc }>;
    const doc = (rows[0]?.data || { id, coms: [] }) as Doc & { coms?: Doc[]; borrador?: Doc };
    // No se publica directo: queda como borrador hasta que Alba lo apruebe (aprobar_revision).
    doc.borrador = { de: String(a.de || "Mrs. Pink"), x: texto, h: ahora(), tab: Number.isInteger(a.tab) ? a.tab : 0, sc: null, nueva_version: !!a.nueva_version };
    await put("previsiones", id, doc);
    return { ok: true, id, estado: "borrador_sin_aprobar" };
  }
  if (name === "aprobar_revision") {
    const id = String(a.id || "");
    if (!id) throw new Error("Falta el id del entregable (previsiones).");
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = 'previsiones' AND id = ${id}`) as Array<{ data: Doc }>;
    const doc = (rows[0]?.data || null) as (Doc & { coms?: Doc[]; borrador?: Doc }) | null;
    if (!doc || !doc.borrador) throw new Error("No hay ningún borrador sin aprobar para ese id.");
    const b = doc.borrador;
    const coms = Array.isArray(doc.coms) ? doc.coms : (doc.coms = []);
    coms.push({ w: b.de, x: b.x, h: b.h, tab: b.tab, sc: b.sc });
    if (b.nueva_version) doc.estado = null;
    delete doc.borrador;
    await put("previsiones", id, doc);
    return { ok: true, id };
  }

  if (name === "get_mensajes" || name === "save_borrador_mensaje" || name === "enviar_mensaje") {
    const sub = await findSub(ACC(), a.cliente as string, a.cliente_id as string);
    if (!sub) throw new Error("No encuentro la subcuenta de ese cliente en el CRM.");
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${ACC()} AND collection = 'mensajes' AND id = ${sub.id}`) as Array<{ data: Doc }>;
    const doc = (rows[0]?.data || { id: sub.id, sub: sub.id, msgs: [] }) as Doc & { msgs: Doc[] };

    if (name === "get_mensajes") return { subcuenta: sub.nombre, mensajes: doc.msgs || [] };
    if (name === "save_borrador_mensaje") {
      const texto = String(a.texto || "").trim();
      if (!texto) throw new Error("Falta el texto del mensaje.");
      (doc.msgs ||= []).push({ de: "agencia", texto, adjuntos: [], h: ahora(), borrador: true });
      await put("mensajes", String(sub.id), doc);
      return { ok: true };
    }
    // enviar_mensaje
    const msgs = doc.msgs || [];
    const ultimo = [...msgs].reverse().find((m) => m.de === "agencia" && m.borrador);
    if (!ultimo) throw new Error("No hay ningún borrador sin enviar para ese cliente.");
    ultimo.borrador = false;
    await put("mensajes", String(sub.id), doc);
    return { ok: true };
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
