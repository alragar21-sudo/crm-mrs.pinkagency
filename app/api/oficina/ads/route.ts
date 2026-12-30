import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { conexionesDe, listarHerramientas, llamarHerramienta } from "@/lib/mcp-remoto";
import { sql } from "@/lib/db";
import { SUB_AGENCIA } from "@/lib/leads-crm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Obj = Record<string, unknown>;
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) ? n : 0; };

/* Resumen de Meta Ads de los últimos 30 días, por el MCP de Meta conectado (solo lectura). */
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const cli = q.get("cli") || "agencia";
  const pedida = (q.get("cuenta") || "").replace(/\D/g, "");
  if (!/^[\w-]{1,40}$/.test(cli)) return NextResponse.json({ error: "Cliente no válido." }, { status: 400 });
  const acc = user.account_id;
  // La agencia: si ya están sus campañas en el CRM (sincronizadas con el token de Meta), el resumen sale de ahí.
  if (cli === "agencia" && !pedida) {
    const R = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'anuncios' AND data->>'sub' = ${SUB_AGENCIA}`) as Array<{ data: { semanas?: Array<Record<string, unknown>> } }>;
    if (R.length) {
      const desde = new Date(Date.now() - 35 * 864e5).toISOString().slice(0, 10);
      const W = R.flatMap((r) => r.data.semanas || []).filter((w) => String(w.inicio) >= desde);
      const sum = (k: string) => W.reduce((t, w) => t + num(w[k]), 0);
      const leads = W.reduce((t, w) => t + num((w.acciones as Record<string, unknown> | undefined)?.formulario), 0);
      const gasto = sum("inversion"), clics = sum("clics"), imp = sum("impresiones");
      return NextResponse.json({ ok: true, fuente: "crm", periodo: "últimas 4 semanas", gasto, impresiones: imp, clics, ctr: imp ? (clics / imp) * 100 : 0, cpc: clics ? gasto / clics : 0, leads, cpl: leads ? gasto / leads : 0, campanas: R.length });
    }
  }
  const con = (await conexionesDe(acc, cli)).find((c) => /facebook|meta/i.test(c.url + " " + c.n));
  if (!con) return NextResponse.json({ ok: false, motivo: "sin_meta" });
  try {
    const tools = await listarHerramientas(acc, con);
    const esq = q.get("esq");
    if (esq) { const t = tools.find((x) => x.name === esq); return NextResponse.json({ t: t ? { d: t.description, s: t.inputSchema } : null }); }
    if (!tools.some((t) => t.name === "ads_get_ad_entities")) return NextResponse.json({ ok: false, motivo: "sin_herramienta" });
    let nombres: string[] = [];
    const accTxt = await llamarHerramienta(acc, con, "ads_get_ad_accounts", {});
    const cuentas = [...new Set([...accTxt.matchAll(/(?:act_|(?:account_?id|"id")\W{0,4})(\d{6,})/gi)].map((m) => "act_" + m[1]))];
    try {
      const ja = JSON.parse(accTxt.slice(accTxt.indexOf("{"))) as { ad_accounts?: Obj[] };
      const L = (ja.ad_accounts || []).filter((a) => a.is_queryable !== false);
      const mia = L.find((a) => /pink/i.test(String(a.ad_account_name) + " " + String(a.business_name)));
      if (pedida) cuentas.unshift("act_" + pedida);
      else if (mia) cuentas.unshift("act_" + String(mia.ad_account_id));
      else return NextResponse.json({ ok: false, motivo: "elige_cuenta", cuentasMeta: L.map((a) => ({ id: String(a.ad_account_id), n: String(a.ad_account_name), b: String(a.business_name || "") })).slice(0, 100) });
      nombres = L.map((a) => String(a.ad_account_name) + " · " + String(a.business_name)).slice(0, 80);
    } catch { /* texto */ }
    if (!cuentas.length) return NextResponse.json({ ok: false, motivo: "sin_cuenta", detalle: accTxt.slice(0, 300) });
    const args: Obj = { ad_account_id: cuentas[0].replace(/^act_/, ""), level: "account", date_preset: "last_30d", fields: ["amount_spent", "impressions", "clicks", "ctr", "cpc", "leads", "cost_per_lead"] };
    let txt = "";
    try { txt = await llamarHerramienta(acc, con, "ads_get_ad_entities", args); }
    catch (e) { return NextResponse.json({ ok: false, motivo: "error", detalle: String((e as Error).message || e).slice(0, 300) }); }
    let d: Obj = {};
    try {
      const j = JSON.parse(txt.slice(txt.indexOf("{"))) as Obj;
      let ent = j.ad_entities as unknown;
      if (typeof ent === "string") { try { ent = JSON.parse(ent); } catch { ent = null; } }
      const arr = ((ent as Obj[]) || j.data || j.entities || j.results || j.rows || [j]) as Obj[];
      d = (Array.isArray(arr) ? arr[0] : arr) || {};
      if (d.insights && typeof d.insights === "object") d = { ...d, ...((((d.insights as Obj).data as Obj[]) || [])[0] || (d.insights as Obj)) };
      if (d.metrics && typeof d.metrics === "object") d = { ...d, ...(d.metrics as Obj) };
    } catch { /* texto */ }
    const acciones = (Array.isArray(d.actions) ? d.actions : []) as Obj[];
    const leads = num(d.leads) || acciones.filter((a) => /lead/i.test(String(a.action_type))).reduce((s, a) => Math.max(s, num(a.value)), 0);
    const gasto = num(d.spend ?? d.amount_spent);
    return NextResponse.json({
      ok: true, cuenta: cuentas[0], periodo: "últimos 30 días",
      gasto, impresiones: num(d.impressions), clics: num(d.clicks), ctr: num(d.ctr), cpc: num(d.cpc), leads, cpl: leads ? gasto / leads : 0,
      salida: q.get("debug") ? txt.slice(0, 2500) : "",
    });
  } catch (e) {
    return NextResponse.json({ ok: false, motivo: "error", detalle: String((e as Error).message || e).slice(0, 300) });
  }
}
