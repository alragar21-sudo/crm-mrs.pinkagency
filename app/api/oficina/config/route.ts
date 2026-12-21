import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { crearSubcuenta, sincronizarCliente, subcuentas } from "@/lib/sync-crm";

export const dynamic = "force-dynamic";

/* Configuración de un cliente en la Oficina: su subcuenta del CRM y la sincronización. */
const CLI = /^[a-z0-9_-]{1,40}$/;

async function setSub(acc: string, cli: string, sub: string) {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_clientes' AND id = ${cli}`) as Array<{ data: Record<string, unknown> }>;
  const data = { ...(r[0]?.data || {}), sub };
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at) VALUES (${acc}, 'of_clientes', ${cli}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const acc = user.account_id;
  const b = await req.json().catch(() => ({}));
  const cli = String(b.cli || "");
  if (b.accion === "subcuentas") return NextResponse.json({ subcuentas: await subcuentas(acc) });
  if (!CLI.test(cli)) return NextResponse.json({ error: "Cliente no válido." }, { status: 400 });
  if (b.accion === "vincular") {
    const sub = String(b.sub || "");
    if (sub && !(await subcuentas(acc)).some((s) => s.id === sub)) return NextResponse.json({ error: "Subcuenta no encontrada." }, { status: 404 });
    await setSub(acc, cli, sub);
    return NextResponse.json(sub ? await sincronizarCliente(acc, cli) : { ok: true });
  }
  if (b.accion === "crear-sub") {
    const nombre = String(b.nombre || "").trim().slice(0, 80);
    if (!nombre) return NextResponse.json({ error: "Falta el nombre." }, { status: 400 });
    const sub = await crearSubcuenta(acc, { nombre, sector: String(b.sector || "").slice(0, 120), email: String(b.email || "").slice(0, 160) });
    await setSub(acc, cli, sub);
    return NextResponse.json(await sincronizarCliente(acc, cli));
  }
  if (b.accion === "sincronizar") return NextResponse.json(await sincronizarCliente(acc, cli));
  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}
