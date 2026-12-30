import { sql } from "./db";
import { setDoc } from "./records";
import { DEFAULT_ACCOUNT_ID, uid } from "./account";
import { SUB_AGENCIA } from "./leads-crm";

/* Leads de los formularios instantáneos de Meta (anuncios de Facebook e Instagram).
   Cada pocos minutos se leen los formularios de la página y los leads nuevos entran en el CRM:
   contacto en la subcuenta de la agencia y oportunidad en «Lead».
   - META_LEADS_TOKEN: token del usuario del sistema (leads_retrieval, pages_show_list,
     pages_read_engagement, pages_manage_ads, ads_management). Solo en Vercel.
   - META_PAGE_ID: página de Facebook de la agencia.
   Cada lead de Meta se apunta en crm_inbound_events con su id: entra una sola vez, aunque
   después se borre el contacto en el CRM. Si la ejecución se corta antes de guardarlo, la
   reserva (sin «hecho») se recupera pasados 10 minutos. */

const GRAPH = "https://graph.facebook.com/v25.0";
const DIAS = 7;

type Campo = { name: string; values?: string[] };
export type LeadMeta = { id: string; created_time?: string; field_data?: Campo[]; campaign_name?: string; adset_name?: string; ad_name?: string; platform?: string };
type Pregunta = { key?: string; label?: string; type?: string; options?: Array<{ key?: string; value?: string }> };
type Formulario = { id: string; name?: string; questions?: Pregunta[] };

export async function graph<T>(ruta: string, token: string, q: Record<string, string> = {}): Promise<T> {
  const u = new URL(ruta.startsWith("https://") ? ruta : GRAPH + "/" + ruta);
  if (u.origin !== "https://graph.facebook.com") throw new Error("Dirección de Meta no válida.");
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  u.searchParams.delete("access_token");
  const r = await fetch(u, { headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("Meta: " + (j.error?.message || "error " + r.status));
  return j as T;
}

export async function todas<T>(ruta: string, token: string, q: Record<string, string>): Promise<T[]> {
  const out: T[] = [];
  let sig: string | undefined = ruta;
  for (let k = 0; sig && k < 20; k++) {
    const r: { data?: T[]; paging?: { next?: string } } = await graph(sig, token, k ? {} : q);
    out.push(...(r.data || []));
    sig = r.paging?.next;
  }
  return out;
}

const corta = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const PLATAFORMA: Record<string, string> = { fb: "Facebook", ig: "Instagram", msg: "Messenger", wa: "WhatsApp", an: "Audience Network" };
const ESTANDAR = new Set(["email", "full_name", "first_name", "last_name", "phone_number", "company_name", "website"]);
// En formularios en español la clave viene traducida («nombre_y_apellidos»): manda el tipo de la pregunta.
const TIPO: Record<string, string> = { PHONE: "phone_number", WORK_EMAIL: "email", WORK_PHONE_NUMBER: "phone_number" };

/** Pasa un lead de Meta a los campos del CRM, con las preguntas y respuestas tal como se leen en el formulario. */
export function leerLead(l: LeadMeta, f: Formulario) {
  const respuestas: Record<string, string> = {}, datos: Record<string, string> = {};
  for (const c of l.field_data || []) {
    const p = (f.questions || []).find((x) => x.key === c.name);
    const tipo = String(p?.type || "").toUpperCase();
    const campo = tipo && tipo !== "CUSTOM" ? TIPO[tipo] || tipo.toLowerCase() : c.name;
    if (ESTANDAR.has(campo)) { datos[campo] ||= (c.values || []).join(", "); continue; }
    const r = (c.values || []).map((x) => p?.options?.find((o) => o.key === x)?.value || x).join(", ");
    respuestas[corta(p?.label || c.name.replace(/_/g, " "), 200)] = corta(r, 500);
  }
  const v = (n: string) => datos[n] || "";
  const email = corta(v("email"), 160);
  return {
    nombre: corta(v("full_name") || [v("first_name"), v("last_name")].filter(Boolean).join(" ") || email || "Lead de Meta", 120),
    email, tel: corta(v("phone_number"), 40), empresa: corta(v("company_name"), 160), web: corta(v("website"), 200), respuestas,
  };
}

async function guardarLead(acc: string, l: LeadMeta, f: Formulario, prueba = false) {
  const d = leerLead(l, f);
  const sub = SUB_AGENCIA;
  const prev = d.email
    ? ((await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'contactos'
        AND data->>'sub' = ${sub} AND lower(data->>'email') = ${d.email.toLowerCase()} ORDER BY updated_at DESC LIMIT 1`) as Array<{ id: string; data: Record<string, any> }>)[0]
    : undefined;
  const old = prev?.data || {};
  const id = prev?.id || "c-meta-" + l.id;
  const ahora = new Date().toISOString();
  const fecha = l.created_time ? new Date(l.created_time) : new Date();
  const creado = old.creado || (Number.isNaN(fecha.getTime()) ? ahora : fecha.toISOString());
  await setDoc(acc, "contactos", id, {
    ...old, sub,
    nombre: old.nombre || d.nombre, email: old.email || d.email, tel: old.tel || d.tel,
    empresa: old.empresa || d.empresa, web: old.web || d.web,
    respuestas: { ...(old.respuestas || {}), ...d.respuestas },
    etiquetas: Array.from(new Set([...(Array.isArray(old.etiquetas) ? old.etiquetas : []), "formulario meta", ...(prueba ? ["lead de prueba"] : [])])),
    fuente: old.fuente || "Meta Ads", campana: old.campana || corta(l.campaign_name, 200),
    // De qué anuncio viene el último formulario que envió: Meta lo manda con cada lead.
    formulario: corta(f.name, 200), anuncio: corta(l.ad_name, 200), conjunto: corta(l.adset_name, 200),
    plataforma: PLATAFORMA[String(l.platform || "").toLowerCase()] || corta(l.platform, 40),
    cita: old.cita || "", notas: old.notas || "", creado, actualizado: ahora,
  });
  const ops = (await sql`SELECT id FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${id} LIMIT 1`) as Array<{ id: string }>;
  if (!ops.length) {
    await setDoc(acc, "oportunidades", prev ? uid("o") : "o-meta-" + l.id, {
      sub, contactoId: id, titulo: "El Desayuno · " + (old.empresa || d.empresa || d.nombre), etapa: "Lead", valor: 0, notas: "", creado: ahora, actualizado: ahora,
    });
  }
}

export async function importarLeadsMeta(): Promise<{ formularios: number; leidos: number; nuevos: number; errores: number }> {
  const token = process.env.META_LEADS_TOKEN, pagina = process.env.META_PAGE_ID;
  if (!token || !pagina) throw new Error("Faltan META_LEADS_TOKEN o META_PAGE_ID en Vercel.");
  const acc = DEFAULT_ACCOUNT_ID;
  // Los formularios se leen con el token de la página, que se pide con el del usuario del sistema.
  const { access_token: tp } = await graph<{ access_token?: string }>(pagina, token, { fields: "access_token" });
  if (!tp) throw new Error("El token no tiene acceso a la página de Facebook.");
  const formularios = await todas<Formulario>(`${pagina}/leadgen_forms`, tp, { fields: "id,name,questions", limit: "50" });
  const desde = Date.now() - DIAS * 86_400_000;
  let leidos = 0, nuevos = 0, errores = 0;
  for (const f of formularios) {
    // Un formulario que falla no impide leer los demás: se cuenta el error y se sigue.
    try {
      // La fecha se comprueba aquí y no en Meta, para no depender de su filtro.
      const q = { fields: "id,created_time,field_data,campaign_name,adset_name,ad_name,platform", limit: "100" };
      const reales = await todas<LeadMeta>(`${f.id}/leads`, tp, q);
      // Los de la herramienta de pruebas de Meta van en una lista aparte. Si no se puede leer, no afecta a los reales.
      const pruebas = await todas<LeadMeta>(`${f.id}/test_leads`, tp, q)
        .catch((e) => { console.warn("meta-leads pruebas", f.id, (e as Error).message); return [] as LeadMeta[]; });
      const dePrueba = new Set(pruebas.map((l) => l.id));
      const leads = [...new Map([...reales, ...pruebas].map((l) => [l.id, l])).values()]
        .filter((l) => !l.created_time || !(Date.parse(l.created_time) < desde));
      leidos += leads.length;
      for (const l of leads.reverse()) {
        const ev = "meta-" + l.id;
        // Se reserva el lead antes de guardarlo: si dos ejecuciones coinciden, solo lo mete una.
        // Una reserva que no llegó a marcarse como hecha (la ejecución se cortó) se recupera a los 10 minutos.
        const mio = (await sql`INSERT INTO crm_inbound_events (id, account_id, source, payload)
          VALUES (${ev}, ${acc}, 'meta', ${JSON.stringify({ lead: l.id, formulario: f.id })}::jsonb)
          ON CONFLICT (id) DO UPDATE SET created_at = now()
          WHERE crm_inbound_events.payload->>'hecho' IS NULL AND crm_inbound_events.created_at < now() - interval '10 minutes'
          RETURNING id`) as Array<{ id: string }>;
        if (!mio.length) continue;
        try {
          await guardarLead(acc, l, f, dePrueba.has(l.id));
          await sql`UPDATE crm_inbound_events SET payload = payload || '{"hecho":true}'::jsonb WHERE id = ${ev}`;
          nuevos++;
        } catch (e) {
          errores++;
          console.error("meta-leads", l.id, (e as Error).message);
          await sql`DELETE FROM crm_inbound_events WHERE id = ${ev}`; // se reintenta en la siguiente pasada
        }
      }
    } catch (e) {
      errores++;
      console.error("meta-leads formulario", f.id, (e as Error).message);
    }
  }
  return { formularios: formularios.length, leidos, nuevos, errores };
}
