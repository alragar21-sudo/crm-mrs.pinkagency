import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { uid } from "@/lib/account";

/* Los leads de la Oficina (de las landings, de anuncios o metidos a mano) también viven en el CRM,
   en la subcuenta de la agencia: un contacto y su oportunidad en el pipeline. */
export const SUB_AGENCIA = "s-mrspink-agency";
export const subAgencia = (s: string) => (!s || s === "s-mrspink" ? SUB_AGENCIA : s);

const ETAPA: Record<string, string> = { sinresp: "No responde", cliente: "Cliente", enviada: "Propuesta enviada", descartado: "Perdido", descartada: "Perdido", perdido: "Perdido" };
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
    landing: prev.landing || (land && land !== "manual" ? "/" + land : ""),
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
