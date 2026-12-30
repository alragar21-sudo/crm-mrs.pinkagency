import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { DEFAULT_ACCOUNT_ID } from "@/lib/account";
import { graph, todas } from "@/lib/meta-leads";
import { SUB_AGENCIA } from "@/lib/leads-crm";

/* Campañas de Meta Ads de la agencia → CRM (colección anuncios, una por campaña con sus semanas).
   Usa el mismo token de Meta que los leads (META_LEADS_TOKEN, solo en Vercel) y la cuenta publicitaria
   META_AD_ACCOUNT_ID si está; si no, la del anunciante de las campañas de los leads. Solo lectura. */
type Fila = { campaign_id?: string; campaign_name?: string; objective?: string; date_start?: string; spend?: string; impressions?: string; clicks?: string; actions?: Array<{ action_type?: string; value?: string }> };
const n = (v: unknown) => { const x = Number(v); return isFinite(x) ? x : 0; };
const lunes = (d: string) => { const t = new Date(d + "T12:00:00Z"); const k = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };

async function cuenta(token: string): Promise<{ id: string; nombre: string } | null> {
  const env = (process.env.META_AD_ACCOUNT_ID || "").replace(/\D/g, "");
  if (env) { const a = await graph<{ name?: string }>("act_" + env, token, { fields: "name" }).catch(() => ({ name: "" })); return { id: env, nombre: a.name || "" }; }
  const L = await todas<{ account_id?: string; name?: string; account_status?: number }>("me/adaccounts", token, { fields: "account_id,name,account_status", limit: "50" }).catch(() => []);
  const mia = L.find((a) => /pink/i.test(a.name || "")) || (L.length === 1 ? L[0] : null);
  return mia && mia.account_id ? { id: mia.account_id, nombre: mia.name || "" } : null;
}

export async function sincronizarAnuncios(acc = DEFAULT_ACCOUNT_ID): Promise<Record<string, unknown>> {
  const token = process.env.META_LEADS_TOKEN;
  if (!token) return { ok: false, motivo: "sin_token" };
  const c = await cuenta(token);
  if (!c) return { ok: false, motivo: "sin_cuenta" };
  const filas = await todas<Fila>("act_" + c.id + "/insights", token, {
    level: "campaign", time_increment: "7", date_preset: "last_90d", limit: "200",
    fields: "campaign_id,campaign_name,objective,spend,impressions,clicks,actions",
  });
  const camp = new Map<string, { nombre: string; objetivo: string; semanas: Map<string, Record<string, unknown>> }>();
  for (const f of filas) {
    if (!f.campaign_id || !f.date_start) continue;
    const x = camp.get(f.campaign_id) || { nombre: f.campaign_name || "Campaña", objetivo: f.objective || "", semanas: new Map() };
    const A = f.actions || [], val = (re: RegExp) => A.filter((a) => re.test(a.action_type || "")).reduce((t, a) => Math.max(t, n(a.value)), 0);
    const ac = { formulario: val(/^(lead|onsite_conversion\.lead_grouped|leadgen_grouped)$/), mensaje: val(/messaging_conversation_started/), llamada: val(/click_to_call/), reserva: val(/schedule/), compra: val(/^(purchase|omni_purchase)$/) };
    const sem = lunes(f.date_start), prev = (x.semanas.get(sem) || {}) as Record<string, number>;
    x.semanas.set(sem, { inicio: sem, inversion: n(prev.inversion) + n(f.spend), impresiones: n(prev.impresiones) + n(f.impressions), clics: n(prev.clics) + n(f.clicks),
      conversiones: n(prev.conversiones) + ac.formulario + ac.mensaje + ac.llamada + ac.reserva + ac.compra, acciones: ac });
    camp.set(f.campaign_id, x);
  }
  let estados: Record<string, string> = {};
  if (camp.size) {
    const E = await todas<{ id: string; effective_status?: string }>("act_" + c.id + "/campaigns", token, { fields: "id,effective_status", limit: "200" }).catch(() => []);
    estados = Object.fromEntries(E.map((e) => [e.id, e.effective_status === "ACTIVE" ? "activa" : "pausada"]));
  }
  for (const [id, x] of camp) {
    await setDoc(acc, "anuncios", "meta-" + id, { sub: SUB_AGENCIA, plataforma: "Meta Ads", campana: x.nombre, objetivo: x.objetivo, estado: estados[id] || "pausada", externalId: id, semanas: [...x.semanas.values()].sort((a, b) => String(a.inicio).localeCompare(String(b.inicio))), actualizado: new Date().toISOString() });
  }
  // Estado de la integración en el CRM
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'integraciones' AND id = ${SUB_AGENCIA}`) as Array<{ data: Record<string, unknown> }>;
  const ig = r[0]?.data || {};
  const meta = (ig.meta || {}) as Record<string, unknown>;
  await setDoc(acc, "integraciones", SUB_AGENCIA, { ...ig, meta: { ...meta, estado: "conectada", metodo: meta.metodo || "token", cuentaId: "act_" + c.id, cuentaNombre: c.nombre || meta.cuentaNombre || "Mrs Pink Agency", ultimaSync: new Date().toISOString(), error: "" } });
  return { ok: true, cuenta: c.nombre || c.id, campanas: camp.size, filas: filas.length };
}
