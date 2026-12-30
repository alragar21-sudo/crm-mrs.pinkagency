import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { conexionesDe, llamarHerramienta } from "@/lib/mcp-remoto";
import { sincronizarAnuncios } from "@/lib/ads-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/* Trae de Meta (por el MCP conectado, solo lectura) las campañas y sus semanas, y las escribe en el CRM (anuncios). */
export async function GET(req: Request) {
  const s = process.env.CRON_SECRET;
  const cron = !!s && req.headers.get("authorization") === "Bearer " + s;
  if (!cron && !(await getTeamUser())) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  try { const r = await sincronizarAnuncios(); console.log("ads-sync", JSON.stringify(r)); return NextResponse.json(r); }
  catch (e) { console.error("ads-sync", (e as Error).message); return NextResponse.json({ ok: false, motivo: "error", detalle: (e as Error).message.slice(0, 300) }, { status: 500 }); }
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { cli?: string; cuenta?: string; prueba?: boolean };
  const cli = String(b.cli || "agencia");
  if (!/^[\w-]{1,40}$/.test(cli)) return NextResponse.json({ error: "Cliente no válido." }, { status: 400 });
  if (b.prueba) {
    const con = (await conexionesDe(user.account_id, cli)).find((c) => /facebook|meta/i.test(c.url + " " + c.n));
    if (!con) return NextResponse.json({ ok: false, motivo: "sin_meta" });
    const txt = await llamarHerramienta(user.account_id, con, "ads_get_ad_entities", {
      ad_account_id: String(b.cuenta || "").replace(/\D/g, ""), level: "campaign", date_preset: "last_90d", time_increment: "7",
      fields: ["name", "objective", "effective_status", "amount_spent", "impressions", "clicks", "leads"],
    }).catch((e) => "ERROR " + String((e as Error).message || e));
    return NextResponse.json({ ok: true, salida: txt.slice(0, 4000) });
  }
  try { return NextResponse.json(await sincronizarAnuncios(user.account_id)); }
  catch (e) { return NextResponse.json({ ok: false, motivo: "error", detalle: (e as Error).message.slice(0, 300) }); }
}
