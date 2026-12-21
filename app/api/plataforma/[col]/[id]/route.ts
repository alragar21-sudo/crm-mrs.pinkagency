import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { isPCol, putDoc } from "@/lib/plataforma";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ col: string; id: string }> };

// Guardado de la agencia: un documento entero (cliente, tarea, aviso o revisión). Los clientes no pueden.
export async function PUT(req: Request, { params }: Params) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { col, id } = await params;
  if (!isPCol(col) || !/^[\w-]{1,80}$/.test(id)) {
    return NextResponse.json({ error: "Ruta no válida." }, { status: 400 });
  }
  const raw = await req.text();
  if (raw.length > 500_000) return NextResponse.json({ error: "Demasiado grande." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON no válido." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Cuerpo no válido." }, { status: 400 });
  }
  await putDoc(user.account_id, col, id, body as Record<string, unknown>);
  return NextResponse.json({ ok: true });
}

// Borrar una tarea del portal (solo la agencia).
export async function DELETE(_req: Request, { params }: Params) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const { col, id } = await params;
  if (col !== "ptareas" || !/^[\w-]{1,80}$/.test(id)) return NextResponse.json({ error: "Ruta no válida." }, { status: 400 });
  await sql`DELETE FROM crm_records WHERE account_id = ${user.account_id} AND collection = 'ptareas' AND id = ${id}`;
  return NextResponse.json({ ok: true });
}
