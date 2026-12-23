import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { DEFAULT_ACCOUNT_ID, uid } from "@/lib/account";
import { ensureSchema } from "@/lib/schema";
import { subAgencia } from "@/lib/leads-crm";

export const dynamic = "force-dynamic";

/* Webhook de Meta Lead Ads (formularios instantáneos de Facebook e Instagram).
   Meta avisa aquí cada vez que alguien envía un formulario; con ese aviso pedimos el lead a la Graph API
   y lo guardamos como un contacto más del CRM, igual que los de las landings (/api/webhooks/lead).

   Variables:
   - META_APP_SECRET: secreto de la app de Meta. Sirve para comprobar que el aviso viene de Meta.
   - META_VERIFY_TOKEN: texto que eliges tú y pegas también en la app de Meta al suscribir el webhook.
   - META_PAGE_TOKEN: token (de usuario del sistema o de página) con leads_retrieval sobre la página.
   - META_LEAD_SUB: subcuenta destino (por defecto, la de la agencia).
   - META_GRAPH_VERSION: versión de la Graph API (por defecto v21.0).

   En la app de Meta: producto Webhooks → objeto «Page» → campo «leadgen», con esta URL y META_VERIFY_TOKEN.
   Después, la página tiene que suscribir la app: POST /{page-id}/subscribed_apps?subscribed_fields=leadgen. */

const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v21.0"}`;
const str = (v: unknown, n = 300) => String(v ?? "").trim().slice(0, n);

type Campo = { name: string; values?: string[] };
type Lead = {
  id: string; created_time?: string; field_data?: Campo[];
  campaign_name?: string; adset_name?: string; ad_name?: string; form_id?: string; platform?: string;
};

// Verificación de la suscripción (Meta llama con GET una vez al configurar el webhook).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ok = u.searchParams.get("hub.mode") === "subscribe" && !!process.env.META_VERIFY_TOKEN
    && u.searchParams.get("hub.verify_token") === process.env.META_VERIFY_TOKEN;
  return ok
    ? new NextResponse(u.searchParams.get("hub.challenge") || "", { status: 200, headers: { "Content-Type": "text/plain" } })
    : NextResponse.json({ error: "Token de verificación no válido." }, { status: 403 });
}

function firmaValida(raw: string, cabecera: string | null): boolean {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !cabecera?.startsWith("sha256=")) return false;
  const esperado = Buffer.from("sha256=" + createHmac("sha256", secret).update(raw).digest("hex"));
  const recibido = Buffer.from(cabecera);
  return esperado.length === recibido.length && timingSafeEqual(esperado, recibido);
}

async function graph<T>(ruta: string, campos: string): Promise<T> {
  const r = await fetch(`${GRAPH()}/${ruta}?fields=${encodeURIComponent(campos)}&access_token=${encodeURIComponent(process.env.META_PAGE_TOKEN || "")}`, { cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(str((j as any)?.error?.message || `Graph API ${r.status}`, 300));
  return j as T;
}

// Las claves de field_data son internas (p. ej. «¿tienes_ya_un_negocio...?»); el formulario da el texto de cada pregunta.
const etiquetasCache = new Map<string, Record<string, string>>();
async function etiquetas(formId: string): Promise<Record<string, string>> {
  if (!formId) return {};
  if (etiquetasCache.has(formId)) return etiquetasCache.get(formId)!;
  const f = await graph<{ questions?: Array<{ key: string; label?: string }> }>(formId, "questions{key,label}").catch(() => ({ questions: [] as Array<{ key: string; label?: string }> }));
  const m = Object.fromEntries((f.questions || []).map((q) => [q.key, q.label || q.key]));
  etiquetasCache.set(formId, m);
  return m;
}

const CONTACTO = new Set(["full_name", "first_name", "last_name", "email", "phone_number", "company_name", "website"]);

async function guardarLead(lead: Lead, pageId: string) {
  const acc = DEFAULT_ACCOUNT_ID;
  const v: Record<string, string> = {};
  for (const c of lead.field_data || []) v[c.name] = str((c.values || []).join(", "), 500);
  const nombre = str(v.full_name || [v.first_name, v.last_name].filter(Boolean).join(" "), 120) || "Sin nombre";
  const email = str(v.email, 160).toLowerCase();
  const labels = await etiquetas(str(lead.form_id, 40));
  const respuestas = Object.fromEntries(
    Object.entries(v).filter(([k]) => !CONTACTO.has(k)).slice(0, 20).map(([k, x]) => [str(labels[k] || k, 200), x]),
  );
  const sub = subAgencia(process.env.META_LEAD_SUB || "");
  const campana = str(lead.campaign_name, 160);

  const prev = email
    ? ((await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'contactos'
        AND data->>'sub' = ${sub} AND lower(data->>'email') = ${email} ORDER BY updated_at DESC LIMIT 1`) as Array<{ id: string; data: Record<string, any> }>)[0]
    : undefined;
  const id = prev?.id || uid("c");
  const old = prev?.data || {};
  const ahora = new Date().toISOString();
  const contacto = {
    ...old,
    id, sub, nombre: old.nombre || nombre,
    email: email || old.email || "", tel: str(v.phone_number, 40) || old.tel || "",
    empresa: str(v.company_name, 160) || old.empresa || "", web: str(v.website, 200) || old.web || "",
    respuestas: { ...(old.respuestas || {}), ...respuestas },
    // Atribución: Informes agrupa por fuente exacta «Meta Ads» y busca la campaña por su nombre.
    fuente: old.fuente || "Meta Ads",
    campana: old.campana || campana,
    etiquetas: Array.from(new Set([...(Array.isArray(old.etiquetas) ? old.etiquetas : []), "formulario-meta"])),
    formularioMeta: str(lead.form_id, 40), anuncioMeta: str(lead.ad_name, 160), conjuntoMeta: str(lead.adset_name, 160),
    plataformaMeta: str(lead.platform, 20), leadMeta: lead.id, paginaMeta: pageId,
    notas: old.notas || "",
    creado: old.creado || str(lead.created_time, 40) || ahora,
    actualizado: ahora,
  };
  await setDoc(acc, "contactos", id, contacto);

  const ops = (await sql`SELECT id FROM crm_records WHERE account_id = ${acc} AND collection = 'oportunidades' AND data->>'contactoId' = ${id}`) as Array<{ id: string }>;
  if (!ops.length) {
    await setDoc(acc, "oportunidades", uid("o"), {
      sub, contactoId: id, titulo: "El Desayuno · " + (contacto.empresa || contacto.nombre), etapa: "Lead",
      valor: 0, notas: "", creado: contacto.creado, actualizado: ahora,
    });
  }
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!firmaValida(raw, req.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: process.env.META_APP_SECRET ? "Firma no válida." : "Webhook no configurado (falta META_APP_SECRET)." }, { status: 401 });
  }
  let body: any;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Datos no válidos." }, { status: 400 }); }
  if (body?.object !== "page") return NextResponse.json({ ok: true });

  await ensureSchema();
  const avisos = (body.entry || []).flatMap((e: any) =>
    (e.changes || []).filter((c: any) => c.field === "leadgen" && c.value?.leadgen_id).map((c: any) => ({ ...c.value, page_id: str(c.value.page_id || e.id, 40) })),
  );
  const errores: string[] = [];
  for (const a of avisos) {
    const leadId = str(a.leadgen_id, 40);
    // Meta puede repetir el mismo aviso: el id del evento es el del lead, así que el segundo no entra.
    const nuevo = (await sql`
      INSERT INTO crm_inbound_events (id, account_id, source, payload)
      VALUES (${"meta-" + leadId}, ${DEFAULT_ACCOUNT_ID}, ${"meta-lead"}, ${JSON.stringify(a)}::jsonb)
      ON CONFLICT (id) DO NOTHING RETURNING id
    `) as Array<{ id: string }>;
    if (!nuevo.length) continue;
    try {
      const lead = await graph<Lead>(leadId, "created_time,field_data,campaign_name,adset_name,ad_name,form_id,platform");
      await guardarLead(lead, a.page_id);
    } catch (e) {
      // Sin el lead no hay contacto: se borra el evento para que el reintento de Meta pueda entrar.
      await sql`DELETE FROM crm_inbound_events WHERE id = ${"meta-" + leadId}`.catch(() => null);
      errores.push(leadId + ": " + (e instanceof Error ? e.message : String(e)));
    }
  }
  if (errores.length) {
    console.error("[meta-leads]", errores.join(" | "));
    // Con un 500, Meta reintenta el aviso más tarde.
    return NextResponse.json({ ok: false, errores }, { status: 500 });
  }
  return NextResponse.json({ ok: true, leads: avisos.length });
}
