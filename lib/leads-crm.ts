import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { uid } from "@/lib/account";

/* Los leads de la Oficina (de las landings, de anuncios o metidos a mano) también viven en el CRM,
   en la subcuenta de la agencia: un contacto y su oportunidad en el pipeline. */
export const SUB_AGENCIA = "s-mrspink-agency";
export const LAND_META = "formulario-meta"; // «landing» de los leads que entran por un formulario de Meta
export const subAgencia = (s: string) => (!s || s === "s-mrspink" ? SUB_AGENCIA : s);

const ETAPA: Record<string, string> = { cliente: "Cliente", enviada: "Propuesta enviada", descartado: "Perdido", descartada: "Perdido", perdido: "Perdido" };
const txt = (v: unknown, n = 300) => String(v ?? "").trim().slice(0, n);

async function leer(acc: string, col: string, id: string) {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = ${col} AND id = ${id}`) as Array<{ data: Record<string, unknown> }>;
  return r[0]?.data || null;
}

export async function leadAlCRM(acc: string, id: string, p: Record<string, unknown>): Promise<string> {
  if (!p || typeof p !== "object" || p.ej) return "";
  const cid = id.startsWith("c-") ? id : "c-of-" + id;
  const prev = (await leer(acc, "contactos", cid)) || {};
  const resp = Array.isArray(p.resp) ? (p.resp as unknown[][]).slice(0, 20) : [];
  const notas = resp.find((r) => r[0] === "Notas");
  const respuestas = Object.fromEntries(resp.filter((r) => r[0] !== "Notas").map((r) => [txt(r[0], 200), txt(r[1], 500)]));
  const land = txt(p.land, 80);
  const ahora = new Date().toISOString();
  const contacto: Record<string, unknown> = {
    ...prev,
    sub: subAgencia(txt(prev.sub, 60)),
    nombre: txt(p.n, 120) || prev.nombre || "Sin nombre",
    email: txt(p.email, 160) || prev.email || "",
    tel: txt(p.tel, 40) || prev.tel || "",
    empresa: txt(p.neg, 160) || prev.empresa || "",
    web: txt(p.web, 200) || prev.web || "",
    landing: prev.landing || (land && land !== "manual" && land !== LAND_META ? "/" + land : ""),
    respuestas: Object.keys(respuestas).length ? respuestas : prev.respuestas || {},
    cita: txt(p.cita, 40) || prev.cita || "",
    notas: notas ? txt(notas[1], 2000) : prev.notas || "",
    fuente: prev.fuente || (land === "manual" || !land ? "Metido a mano en la Oficina" : "Formulario web · " + land),
    etiquetas: Array.isArray(prev.etiquetas) && (prev.etiquetas as unknown[]).length ? prev.etiquetas : [land === "manual" || !land ? "manual" : land],
    oficinaLead: id,
    creado: prev.creado || txt(p.at, 40) || ahora,
    actualizado: ahora,
  };
  await setDoc(acc, "contactos", cid, contacto);

  const ops = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${cid}`) as Array<{ id: string; data: Record<string, unknown> }>;
  const etapa = ETAPA[txt(p.est, 20)] || (contacto.cita ? "El Desayuno reservado" : "Lead");
  const titulo = "El Desayuno · " + (contacto.empresa || contacto.nombre);
  if (ops.length) {
    for (const o of ops) {
      const fija = ["Negociación", "Cliente", "Perdido"].includes(String(o.data.etapa)) && !ETAPA[txt(p.est, 20)];
      await setDoc(acc, "oportunidades", o.id, { ...o.data, sub: subAgencia(String(o.data.sub || "")), etapa: fija ? o.data.etapa : etapa, actualizado: ahora });
    }
  } else {
    await setDoc(acc, "oportunidades", uid("o"), { sub: contacto.sub, contactoId: cid, titulo, etapa, valor: 0, notas: "", creado: contacto.creado, actualizado: ahora });
  }
  return cid;
}

/** Lead descartado en la Oficina: en el CRM se queda el contacto y su oportunidad pasa a «Perdido». */
export async function leadPerdido(acc: string, id: string): Promise<void> {
  const cid = id.startsWith("c-") ? id : "c-of-" + id;
  await sql`UPDATE crm_records SET data = data || ${JSON.stringify({ etapa: "Perdido", actualizado: new Date().toISOString() })}::jsonb, updated_at = now()
    WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${cid}`;
}

/** Lead borrado del todo (pruebas): fuera de la Oficina y del CRM, con su contacto y sus oportunidades. */
export async function leadBorrar(acc: string, id: string): Promise<void> {
  const cid = id.startsWith("c-") ? id : "c-of-" + id;
  await sql`DELETE FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${cid}`;
  await sql`DELETE FROM crm_records WHERE account_id = ${acc} AND collection = 'contactos' AND id = ${cid}`;
}

export type LeadEntrante = {
  sub: string;
  /** Vacío si no lo ha dado: se conserva el que ya hubiera. */
  nombre: string; email: string; tel: string; empresa: string; web: string;
  landing: string; cita: string; notas: string; fuente: string;
  respuestas: Record<string, string>; etiquetas: string[];
  creado?: string;
  /** Campos propios de la entrada (campaña, anuncio…) que se guardan tal cual en el contacto. */
  extra?: Record<string, unknown>;
};

/** Entrada única de leads (landings y formularios de Meta): contacto y oportunidad en el pipeline.
    Si ya escribió antes con el mismo email (por ejemplo, dejó los datos sin reservar y luego reservó),
    se actualiza el mismo contacto. «nuevoId» fija el id del contacto nuevo para que un reintento no lo duplique. */
export async function guardarLead(acc: string, l: LeadEntrante, nuevoId?: string): Promise<{ id: string; contacto: Record<string, any> }> {
  const email = l.email.toLowerCase();
  const prev = email
    ? ((await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'contactos'
        AND data->>'sub' = ${l.sub} AND lower(data->>'email') = ${email} ORDER BY updated_at DESC LIMIT 1`) as Array<{ id: string; data: Record<string, any> }>)[0]
    : undefined;
  const id = prev?.id || nuevoId || uid("c");
  const old = prev?.data || {};
  const ahora = new Date().toISOString();
  const contacto: Record<string, any> = {
    ...old,
    id, sub: l.sub, nombre: l.nombre || old.nombre || l.email || "Sin nombre",
    email: l.email || old.email || "", tel: l.tel || old.tel || "",
    empresa: l.empresa || old.empresa || "", web: l.web || old.web || "",
    landing: l.landing || old.landing || "", respuestas: { ...(old.respuestas || {}), ...l.respuestas }, cita: l.cita || old.cita || "",
    etiquetas: Array.from(new Set([...(Array.isArray(old.etiquetas) ? old.etiquetas : []), ...l.etiquetas])),
    fuente: old.fuente || l.fuente,
    notas: l.notas || old.notas || "",
    creado: old.creado || l.creado || ahora,
    actualizado: ahora,
    ...(l.extra || {}),
  };
  await setDoc(acc, "contactos", id, contacto);
  // Todos los leads van al pipeline: con reserva, en «El Desayuno reservado»; sin reserva, en «Lead».
  const ops = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${id}`) as Array<{ id: string; data: Record<string, any> }>;
  const etapa = contacto.cita ? "El Desayuno reservado" : "Lead";
  if (ops.length) {
    for (const o of ops) if (l.cita && (o.data.etapa === "Lead" || !o.data.etapa)) await setDoc(acc, "oportunidades", o.id, { ...o.data, etapa, actualizado: ahora });
  } else {
    await setDoc(acc, "oportunidades", nuevoId ? "o-" + nuevoId : uid("o"), {
      sub: l.sub, contactoId: id, titulo: "El Desayuno · " + (contacto.empresa || contacto.nombre), etapa,
      valor: 0, notas: "", creado: contacto.creado, actualizado: ahora,
    });
  }
  return { id, contacto };
}
