import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";
import { leadAlCRM, leadBorrar, leadPerdido } from "@/lib/leads-crm";

export const dynamic = "force-dynamic";

/* Base de datos de la Oficina (lo que en el prototipo guardaba el artefacto).
   Cada colección de la Oficina vive en crm_records como «of_<colección>». Solo equipo. */
const COL = /^[a-z][a-z0-9_]{0,30}$/;
const ID = /^[\w.:-]{1,120}$/;

export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const u = new URL(req.url), col = u.searchParams.get("col") || "", id = u.searchParams.get("id");
  if (!COL.test(col)) return NextResponse.json({ error: "Colección no válida." }, { status: 400 });
  const c = "of_" + col;
  if (id) {
    if (!ID.test(id)) return NextResponse.json({ error: "Id no válido." }, { status: 400 });
    const rows = (await sql`SELECT data FROM crm_records WHERE account_id = ${user.account_id} AND collection = ${c} AND id = ${id}`) as Array<{ data: unknown }>;
    return NextResponse.json({ doc: rows[0]?.data ?? null });
  }
  const rows = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${user.account_id} AND collection = ${c} ORDER BY updated_at ASC`) as Array<{ id: string; data: unknown }>;
  return NextResponse.json({ docs: rows.map((r) => ({ id: r.id, data: r.data })) });
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  let b: { col?: string; id?: string; data?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido." }, { status: 400 }); }
  const col = String(b.col || ""), id = String(b.id || "");
  if (!COL.test(col) || !ID.test(id)) return NextResponse.json({ error: "Colección o id no válidos." }, { status: 400 });
  const body = JSON.stringify(b.data ?? {});
  if (body.length > 900_000) return NextResponse.json({ error: "Documento demasiado grande." }, { status: 413 });
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${user.account_id}, ${"of_" + col}, ${id}, ${body}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
  // Cada lead de la Oficina se copia al CRM (subcuenta de la agencia): si falla, el lead queda guardado igual.
  if (col === "prospectos") await leadAlCRM(user.account_id, id, (b.data || {}) as Record<string, unknown>).catch((e) => console.error("leadAlCRM", e));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const u = new URL(req.url), col = u.searchParams.get("col") || "", id = u.searchParams.get("id") || "";
  if (!COL.test(col) || !ID.test(id)) return NextResponse.json({ error: "Colección o id no válidos." }, { status: 400 });
  await sql`DELETE FROM crm_records WHERE account_id = ${user.account_id} AND collection = ${"of_" + col} AND id = ${id}`;
  if (col === "prospectos") await (new URL(req.url).searchParams.get("purge") ? leadBorrar : leadPerdido)(user.account_id, id).catch(() => {});
  return NextResponse.json({ ok: true });
}
