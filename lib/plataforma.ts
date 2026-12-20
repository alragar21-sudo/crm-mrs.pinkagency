import { sql } from "./db";
import { uid } from "./account";
import type { AuthUser } from "./auth";
import { findSub } from "./crm-metrics";
import { sendEmail } from "./email";
import seed from "./plataforma-seed.json";

const albaEmail = () => process.env.ALBA_EMAIL || "info@mrspinkagency.com";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/* Avisos al cliente por email (Resend). Cada pcliente guarda en su doc el campo
   "avisos": {nuevo, hecha, pendiente, presupuesto, semanal} — por defecto, todos activos. */
export type TipoAviso = "nuevo" | "hecha" | "pendiente" | "presupuesto" | "semanal";
const AVISO_ASUNTO: Record<TipoAviso, string> = {
  nuevo: "Hay algo nuevo que revisar",
  hecha: "Una tarea vuestra está hecha",
  pendiente: "Un pendiente vuestro vence pronto",
  presupuesto: "Nuevo presupuesto",
  semanal: "Vuestro resumen semanal",
};
const emailBase = (titulo: string, cuerpo: string, url: string) => `
  <div style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;max-width:560px;margin:0 auto">
    <div style="background:#530F0E;color:#F6F5EC;padding:20px 24px;border-radius:16px 16px 0 0;font-weight:700">mrs. pink agency</div>
    <div style="background:#FBFAF4;color:#30150E;padding:24px;border-radius:0 0 16px 16px">
      <h1 style="font-size:20px;font-weight:600;margin:0 0 10px">${esc(titulo)}</h1>
      <div style="font-size:14.5px;line-height:1.6">${cuerpo}</div>
      <a href="${esc(url)}" style="display:inline-block;margin-top:18px;background:#530F0E;color:#F6F5EC;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:600;font-size:14px">Ir a vuestro panel</a>
    </div>
  </div>`;

async function emailsDeCliente(acc: string, clienteId: string): Promise<string[]> {
  const rows = (await sql`
    SELECT email FROM crm_auth_users WHERE account_id = ${acc} AND role = 'cliente' AND cliente_id = ${clienteId}
  `) as Array<{ email: string }>;
  return rows.map((r) => r.email);
}

/** Envía un aviso a todos los usuarios del portal de un cliente, si no lo han desactivado. */
export async function notificarCliente(acc: string, c: Doc, tipo: TipoAviso, cuerpoHtml: string): Promise<void> {
  if (c.avisos && c.avisos[tipo] === false) return;
  const emails = await emailsDeCliente(acc, c.id);
  if (!emails.length) return;
  const html = emailBase(AVISO_ASUNTO[tipo], cuerpoHtml, process.env.PORTAL_URL || "https://portal.mrspinkagency.com");
  await Promise.all(emails.map((e) => sendEmail(e, AVISO_ASUNTO[tipo], html)));
}

/*
 * Datos de la plataforma (lado agencia + portal del cliente).
 * Se guardan en la misma tabla crm_records que el CRM, en colecciones propias:
 *   pclientes   ficha, memoria, objetivos, minutas, entregables de cada cliente
 *   ptareas     tareas del tablero (una por documento)
 *   pavisos     notificaciones para la agencia
 *   previsiones comentarios y aprobación de cada entregable (/r/<id>)
 * El CRM no las ve: su bootstrap solo devuelve sus 21 colecciones.
 */
export const PCOLS = ["pclientes", "ptareas", "pavisos", "previsiones"] as const;
export type PCol = (typeof PCOLS)[number];
export const isPCol = (x: string): x is PCol => (PCOLS as readonly string[]).includes(x);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = Record<string, any>;

export async function listCol(acc: string, col: PCol): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = ${col} ORDER BY id
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}

export async function getDoc(acc: string, col: PCol, id: string): Promise<Doc | null> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = ${col} AND id = ${id} LIMIT 1
  `) as Array<{ data: Doc }>;
  return rows[0]?.data ?? null;
}

export async function putDoc(acc: string, col: PCol, id: string, body: Doc): Promise<void> {
  const data = { ...body, id };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, ${col}, ${id}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id)
    DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

/** La primera vez que la agencia abre la plataforma, carga NUC y los clientes de ejemplo. */
export async function seedIfEmpty(acc: string): Promise<void> {
  const has = (await sql`
    SELECT 1 FROM crm_records WHERE account_id = ${acc} AND collection = 'pclientes' LIMIT 1
  `) as unknown[];
  if (has.length) return;
  const put = (col: PCol, d: Doc) => sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, ${col}, ${d.id}, ${JSON.stringify(d)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO NOTHING
  `;
  for (const d of seed.tareas) await put("ptareas", d);
  for (const d of seed.avisos) await put("pavisos", d);
  for (const d of seed.revisiones) await put("previsiones", d);
  // Los clientes van los últimos: si algo falla a medias, se vuelve a intentar entero.
  for (const d of seed.clientes) await put("pclientes", d);
}

// "pendientes" es una colección del CRM (keyed por sub, como contactos u oportunidades),
// no de la plataforma: la crea la agencia desde el CRM o la Oficina por MCP. Aquí solo la
// leemos y la actualizamos para el portal, resolviendo la subcuenta del cliente del portal.
export async function pendientesDe(acc: string, subId: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records
    WHERE account_id = ${acc} AND collection = 'pendientes' AND data->>'sub' = ${subId}
    ORDER BY updated_at DESC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}
async function getPendiente(acc: string, id: string): Promise<Doc | null> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'pendientes' AND id = ${id}
  `) as Array<{ data: Doc }>;
  return rows[0]?.data ?? null;
}
async function putPendiente(acc: string, id: string, body: Doc): Promise<void> {
  const data = { ...body, id };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'pendientes', ${id}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

/** Minutas nuevas con acuerdos del cliente (m[3].cliente) se convierten en pendientes (punto 1). */
export async function crearPendientesDeMinuta(acc: string, c: Doc, minutasNuevas: Doc[]): Promise<void> {
  const items = minutasNuevas.flatMap((m) => (Array.isArray(m) && m[3] && Array.isArray(m[3].cliente) ? (m[3].cliente as string[]) : []));
  if (!items.length) return;
  const sub = await findSub(acc, c.name, c.id);
  if (!sub) return;
  const ahoraIso = new Date().toISOString();
  for (const texto of items) {
    const id = uid("pe");
    await putPendiente(acc, id, { id, sub: sub.id, titulo: String(texto).slice(0, 200), texto: "", tipo: "texto", limite: "", estado: "pendiente", archivos: [], respuesta: "", creado: ahoraIso, actualizado: ahoraIso });
  }
}

// "presupuestos" es otra colección del CRM, keyed por sub, igual que "pendientes".
async function presupuestosDe(acc: string, subId: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records
    WHERE account_id = ${acc} AND collection = 'presupuestos' AND data->>'sub' = ${subId}
    ORDER BY updated_at DESC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}
async function getPresupuesto(acc: string, id: string): Promise<Doc | null> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'presupuestos' AND id = ${id}
  `) as Array<{ data: Doc }>;
  return rows[0]?.data ?? null;
}
async function putPresupuesto(acc: string, id: string, body: Doc): Promise<void> {
  const data = { ...body, id };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'presupuestos', ${id}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}
// "entregables" (biblioteca de entregados) es otra colección del CRM, keyed por sub.
async function entregablesDe(acc: string, subId: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records
    WHERE account_id = ${acc} AND collection = 'entregables' AND data->>'sub' = ${subId}
    ORDER BY data->>'mes' DESC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}

// "mensajes" (mensajería con la agencia) es otra colección del CRM: un doc por sub, id = sub.
async function getMensajes(acc: string, subId: string): Promise<Doc> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'mensajes' AND id = ${subId}
  `) as Array<{ data: Doc }>;
  return rows[0]?.data || { id: subId, sub: subId, msgs: [] };
}
async function putMensajes(acc: string, subId: string, body: Doc): Promise<void> {
  const data = { ...body, id: subId };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${acc}, 'mensajes', ${subId}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

// "estrategias" (histórico de cambios de estrategia) es otra colección del CRM, keyed por sub.
async function estrategiasDe(acc: string, subId: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records
    WHERE account_id = ${acc} AND collection = 'estrategias' AND data->>'sub' = ${subId}
    ORDER BY data->>'fecha' DESC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}

const GANADO_RE = /ganad|cliente|cerrad|firmad/i;
/** Al aceptar un presupuesto, mueve la oportunidad abierta de esa subcuenta a la etapa ganada. */
async function marcarOportunidadGanada(acc: string, subId: string): Promise<void> {
  const rows = (await sql`
    SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'sub' = ${subId}
  `) as Array<{ id: string; data: Doc }>;
  const abiertas = rows.filter((r) => !GANADO_RE.test(String(r.data.etapa || "")) && !/perdid/i.test(String(r.data.etapa || "")));
  const target = abiertas[0];
  if (!target) return;
  const etapaGanada = rows.find((r) => GANADO_RE.test(String(r.data.etapa || "")))?.data.etapa || "Ganado";
  await sql`
    UPDATE crm_records SET data = jsonb_set(data, '{etapa}', ${JSON.stringify(etapaGanada)}::jsonb), updated_at = now()
    WHERE account_id = ${acc} AND collection = 'oportunidades' AND id = ${target.id}
  `;
}

type PortalUser = { email: string; cliente_id: string; created_at: string };

/** Todo lo que ve la agencia. */
async function estadoEquipo(u: AuthUser) {
  await seedIfEmpty(u.account_id);
  const [clientes, tareas, avisos, revisiones, usuarios] = await Promise.all([
    listCol(u.account_id, "pclientes"),
    listCol(u.account_id, "ptareas"),
    listCol(u.account_id, "pavisos"),
    listCol(u.account_id, "previsiones"),
    sql`
      SELECT email, cliente_id, created_at FROM crm_auth_users
      WHERE account_id = ${u.account_id} AND role = 'cliente' ORDER BY created_at
    ` as unknown as Promise<PortalUser[]>,
  ]);
  return {
    me: { role: "equipo", email: u.email, cliente: null },
    clientes,
    tareas,
    avisos,
    revisiones,
    usuarios,
  };
}

// Lo que un cliente puede ver de su propia ficha. Nada interno: ni memoria, ni reglas, ni automatizaciones.
const CLIENTE_VISIBLE = [
  "id", "name", "short", "bg", "fg", "logo", "sector", "lema", "serv", "obj", "integ", "rep",
  "ejemplo", "meet", "min", "f1", "need", "vis", "entregables", "avisos",
];
const TAREA_VISIBLE = ["id", "c", "t", "a", "s", "d", "p", "vis", "coms"];

const pick = (o: Doc, keys: string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

export function vistaCliente(c: Doc): Doc {
  const v = pick(c, CLIENTE_VISIBLE);
  // De la memoria solo sale el posicionamiento, que es lo que enseña «Estrategia y objetivos».
  const pos = c.brain?.[0];
  v.brain = pos ? [[pos[0], [pos[1][0]]]] : [];
  v.mem = [];
  v.autom = [];
  v.madre = [];
  v.ficha = [];
  return v;
}

/** Lo que ve un usuario del portal: solo su cliente, filtrado en el servidor. */
async function estadoCliente(u: AuthUser) {
  const acc = u.account_id;
  const c = u.cliente_id ? await getDoc(acc, "pclientes", u.cliente_id) : null;
  const me = { role: "cliente", email: u.email, cliente: u.cliente_id };
  if (!c) return { me, clientes: [], tareas: [], avisos: [], revisiones: [], usuarios: [], pendientes: [], presupuestos: [], biblioteca: [], estrategias: [], mensajes: [] };
  const tareas = (await listCol(acc, "ptareas"))
    .filter((t) => t.c === c.id && !t.nueva)
    .map((t) => pick(t, TAREA_VISIBLE));
  const ids = new Set((c.entregables || []).map((e: Doc) => e.id));
  // "borrador" es la respuesta de la agente sin aprobar todavía por Alba: nunca sale hacia el cliente.
  const revisiones = (await listCol(acc, "previsiones"))
    .filter((r) => ids.has(r.id))
    .map((r) => { const { borrador: _borrador, ...resto } = r; return resto; });
  const sub = await findSub(acc, c.name, c.id);
  const pendientes = sub ? await pendientesDe(acc, String(sub.id)) : [];
  const presupuestos = sub ? await presupuestosDe(acc, String(sub.id)) : [];
  const biblioteca = sub ? await entregablesDe(acc, String(sub.id)) : [];
  const estrategias = sub ? await estrategiasDe(acc, String(sub.id)) : [];
  // Los borradores de la agente (de === "agencia" && borrador) no se envían al cliente.
  const mensajes = sub ? (await getMensajes(acc, String(sub.id))).msgs.filter((m: Doc) => !m.borrador) : [];
  return { me, clientes: [vistaCliente(c)], tareas, avisos: [], revisiones, usuarios: [], pendientes, presupuestos, biblioteca, estrategias, mensajes };
}

export function estado(u: AuthUser) {
  return u.role === "cliente" ? estadoCliente(u) : estadoEquipo(u);
}

export const ahora = () =>
  new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date())
    .replace(".", "");

export async function aviso(acc: string, t: string, c: string, x: string) {
  const id = uid("a");
  await putDoc(acc, "pavisos", id, { id, t, c, x, ts: new Date().toISOString(), r: false });
}

export class PortalError extends Error {
  status: number;
  constructor(msg: string, status = 400) {
    super(msg);
    this.status = status;
  }
}

const texto = (v: unknown) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new PortalError("Escribe un comentario.");
  if (s.length > 2000) throw new PortalError("El comentario es demasiado largo.");
  return s;
};

/** Lo único que puede hacer un cliente: aprobar, comentar, pedir cambios y avisar a la agencia. */
export async function accionPortal(u: AuthUser, b: Doc, ip = "") {
  const acc = u.account_id;
  const c = u.cliente_id ? await getDoc(acc, "pclientes", u.cliente_id) : null;
  if (!c) throw new PortalError("Tu usuario no tiene un cliente asignado.", 403);
  const quien = "Equipo " + c.short;

  const tarea = async () => {
    const t = typeof b.tarea === "string" ? await getDoc(acc, "ptareas", b.tarea) : null;
    if (!t || t.c !== c.id || t.nueva) throw new PortalError("Tarea no encontrada.", 404);
    return t;
  };
  const revision = async () => {
    const id = typeof b.entregable === "string" ? b.entregable : "";
    if (!(c.entregables || []).some((e: Doc) => e.id === id)) throw new PortalError("Entregable no encontrado.", 404);
    const r = (await getDoc(acc, "previsiones", id)) || { id, coms: [], estado: null };
    const it = c.entregables.find((e: Doc) => e.id === id);
    return { r, it };
  };

  switch (b.accion) {
    case "aprobar": {
      const t = await tarea();
      if (t.s !== "cliente") throw new PortalError("Esta tarea todavía no está para aprobar.");
      t.s = "hecha";
      t.p = 3;
      (t.reg ||= []).push(["Aprobada por el cliente desde su portal", ahora()]);
      await putDoc(acc, "ptareas", t.id, t);
      await aviso(acc, "aprob", c.id, `Aprobó «${t.t}» desde su portal.`);
      break;
    }
    case "comentar":
    case "cambios": {
      const t = await tarea();
      const x = texto(b.texto);
      (t.coms ||= []).push([quien, x, ahora()]);
      if (b.accion === "cambios") {
        t.s = "curso";
        t.p = 1;
        (t.reg ||= []).push(["El cliente pide cambios: " + x, ahora()]);
        await aviso(acc, "coment", c.id, `Pide cambios en «${t.t}»: «${x}»`);
      } else {
        (t.reg ||= []).push(["Comentario del cliente: " + x, ahora()]);
        await aviso(acc, "coment", c.id, `Comentó en «${t.t}»: «${x}»`);
      }
      await putDoc(acc, "ptareas", t.id, t);
      break;
    }
    case "necesidad": {
      const n = (c.need || [])[Number(b.indice)];
      if (!n) throw new PortalError("No encontrado.", 404);
      await aviso(acc, "coment", c.id, `Marca como hecho: «${n}»`);
      break;
    }
    case "acceso": {
      await aviso(acc, "acceso", c.id, "Pide un acceso nuevo desde su portal.");
      break;
    }
    case "rev-comentar": {
      const { r, it } = await revision();
      const x = texto(b.texto);
      const tab = Number.isInteger(b.tab) ? b.tab : 0;
      const sc = Number.isInteger(b.sc) ? b.sc : null;
      (r.coms ||= []).push({ w: quien, x, h: ahora(), tab, sc });
      await putDoc(acc, "previsiones", r.id, r);
      await aviso(acc, "coment", c.id, `Comentó en «${it.t}»: «${x}»`);
      break;
    }
    case "rev-aprobar": {
      const { r, it } = await revision();
      if (r.estado) throw new PortalError("Ya está aprobado.");
      r.estado = `Aprobado por ${quien} · ${ahora()}`;
      (r.coms ||= []).push({ w: quien, x: "Aprobado tal cual.", h: ahora(), tab: Number.isInteger(b.tab) ? b.tab : 0 });
      await putDoc(acc, "previsiones", r.id, r);
      await aviso(acc, "aprob", c.id, `Aprobó «${it.t}» desde su página de revisión.`);
      break;
    }
    case "pendiente-responder": {
      const id = typeof b.pendiente === "string" ? b.pendiente : "";
      const p = id ? await getPendiente(acc, id) : null;
      const sub = await findSub(acc, c.name, c.id);
      if (!p || !sub || p.sub !== sub.id) throw new PortalError("Pendiente no encontrado.", 404);
      if (p.estado === "revisado") throw new PortalError("Esto ya está revisado.");
      const respuesta = typeof b.respuesta === "string" ? b.respuesta.trim().slice(0, 2000) : p.respuesta || "";
      const archivos = Array.isArray(b.archivos) ? b.archivos.slice(0, 10) : p.archivos || [];
      if (!respuesta && !archivos.length) throw new PortalError("Escribe una respuesta o adjunta algo.");
      p.respuesta = respuesta;
      p.archivos = archivos;
      p.estado = "enviado";
      p.actualizado = ahora();
      await putPendiente(acc, p.id, p);
      await aviso(acc, "coment", c.id, `Ha respondido a «${p.titulo}».`);
      break;
    }
    case "presupuesto-aceptar": {
      const id = typeof b.presupuesto === "string" ? b.presupuesto : "";
      const pr = id ? await getPresupuesto(acc, id) : null;
      const sub = await findSub(acc, c.name, c.id);
      if (!pr || !sub || pr.sub !== sub.id) throw new PortalError("Presupuesto no encontrado.", 404);
      if (pr.estado === "aceptado") throw new PortalError("Ya está aceptado.");
      const nombre = texto(b.nombre);
      const cargo = typeof b.cargo === "string" ? b.cargo.trim().slice(0, 120) : "";
      if (!b.ok) throw new PortalError("Marca la casilla de aceptación.");
      pr.estado = "aceptado";
      pr.aceptacion = { nombre, cargo, fecha: new Date().toISOString(), ip, version: pr.version };
      pr.actualizado = ahora();
      await putPresupuesto(acc, pr.id, pr);
      await marcarOportunidadGanada(acc, String(sub.id));
      await aviso(acc, "aprob", c.id, `Aceptó el ${String(pr.tipo || "presupuesto").toLowerCase()} «${pr.ref || pr.id}».`);
      await sendEmail(
        albaEmail(),
        `${c.name} ha aceptado un ${String(pr.tipo || "presupuesto").toLowerCase()}`,
        `<p><b>${esc(nombre)}</b>${cargo ? " (" + esc(cargo) + ")" : ""} de <b>${esc(c.name)}</b> ha aceptado el ${esc(String(pr.tipo || "presupuesto").toLowerCase())} <b>${esc(pr.ref || pr.id)}</b>.</p>`,
      );
      break;
    }
    case "avisos-prefs": {
      const tipos: TipoAviso[] = ["nuevo", "hecha", "pendiente", "presupuesto", "semanal"];
      const avisos: Record<string, boolean> = {};
      for (const t of tipos) avisos[t] = b.avisos && typeof b.avisos === "object" ? (b.avisos as Doc)[t] !== false : true;
      c.avisos = avisos;
      await putDoc(acc, "pclientes", c.id, c);
      break;
    }
    case "mensaje-enviar": {
      const sub = await findSub(acc, c.name, c.id);
      if (!sub) throw new PortalError("No encontramos vuestra subcuenta.", 404);
      const x = texto(b.texto);
      const adjuntos = Array.isArray(b.adjuntos) ? b.adjuntos.slice(0, 5) : [];
      const doc = await getMensajes(acc, String(sub.id));
      (doc.msgs ||= []).push({ de: "cliente", texto: x, adjuntos, h: ahora(), borrador: false });
      await putMensajes(acc, String(sub.id), doc);
      await aviso(acc, "coment", c.id, `Mensaje nuevo: «${x}»`);
      break;
    }
    case "presupuesto-cambios": {
      const id = typeof b.presupuesto === "string" ? b.presupuesto : "";
      const pr = id ? await getPresupuesto(acc, id) : null;
      const sub = await findSub(acc, c.name, c.id);
      if (!pr || !sub || pr.sub !== sub.id) throw new PortalError("Presupuesto no encontrado.", 404);
      const x = texto(b.texto);
      (pr.comentarios ||= []).push({ w: quien, x, h: ahora() });
      pr.estado = "cambios";
      pr.actualizado = ahora();
      await putPresupuesto(acc, pr.id, pr);
      await aviso(acc, "coment", c.id, `Pide cambios en «${pr.ref || pr.id}»: «${x}»`);
      break;
    }
    default:
      throw new PortalError("Acción no válida.");
  }
  return estadoCliente(u);
}
