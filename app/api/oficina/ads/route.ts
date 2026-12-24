import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { conexionesDe, listarHerramientas, llamarHerramienta } from "@/lib/mcp-remoto";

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
  const con = (await conexionesDe(acc, cli)).find((c) => /facebook|meta/i.test(c.url + " " + c.n));
  if (!con) return NextResponse.json({ ok: false, motivo: "sin_meta" });
  try {
    const tools = await listarHerramientas(acc, con);
    const esq = q.get("esq");
    if (esq) { const t = tools.find((x) => x.name === esq); return NextResponse.json({ t: t ? { d: t.description, s: t.inputSchema } : null }); }
    const cand = tools.filter((t) => /insight|performance|report|metric/i.test(t.name));
    const ins = cand.find((t) => /performance_trend/i.test(t.name)) || cand.find((t) => /get_insights$|_insights$|insights_get|get_performance/i.test(t.name)) || cand.find((t) => !/context|advertiser/i.test(t.name)) || cand[0];
    if (!ins) return NextResponse.json({ ok: false, motivo: "sin_herramienta" });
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
    const props = Object.keys(((ins.inputSchema || {}) as { properties?: Obj }).properties || {});
    const args: Obj = {};
    const put = (re: RegExp, v: unknown) => { const k = props.find((p) => re.test(p)); if (k && !(k in args)) args[k] = v; };
    const P = ((ins.inputSchema || {}) as { properties?: Record<string, { type?: string; enum?: unknown[] }> }).properties || {};
    for (const k of props) {
      const t = P[k] || {};
      if (/ids$/i.test(k)) continue;
      else if (/entity_type|object_type/i.test(k)) args[k] = (t.enum || []).find((v) => /account/i.test(String(v))) ?? "account";
      else if (/^(ad_)?account(_id)?$|^object_id$|^id$|^entity_id$/i.test(k)) args[k] = cuentas[0].replace(/^act_/, "");
    }
    put(/date_preset/i, "last_30d");
    put(/^level$/i, "account");
    put(/^fields$/i, ["spend", "impressions", "clicks", "ctr", "cpc", "actions", "cost_per_action_type"]);
    let txt = "";
    try { txt = await llamarHerramienta(acc, con, ins.name, args); }
    catch (e) { return NextResponse.json({ ok: false, motivo: "error", detalle: String((e as Error).message || e).slice(0, 300), herramienta: ins.name, esquema: JSON.stringify(P).slice(0, 1500) }); }
    let d: Obj = {};
    try { const j = JSON.parse(txt.slice(txt.indexOf("{"))) as Obj; const arr = (j.data || j.insights || j.results || [j]) as Obj[]; d = (Array.isArray(arr) ? arr[0] : arr) || {}; } catch { /* texto */ }
    const acciones = (Array.isArray(d.actions) ? d.actions : []) as Obj[];
    const leads = acciones.filter((a) => /lead/i.test(String(a.action_type))).reduce((s, a) => Math.max(s, num(a.value)), 0);
    const gasto = num(d.spend);
    return NextResponse.json({
      ok: true, cuenta: cuentas[0], periodo: "últimos 30 días", herramienta: ins.name,
      gasto, impresiones: num(d.impressions), clics: num(d.clicks), ctr: num(d.ctr), cpc: num(d.cpc), leads, cpl: leads ? gasto / leads : 0,
      texto: Object.keys(d).length ? "" : txt.slice(0, 600), opciones: cand.map((t) => t.name), salida: txt.slice(0, 2500),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, motivo: "error", detalle: String((e as Error).message || e).slice(0, 300) });
  }
}
