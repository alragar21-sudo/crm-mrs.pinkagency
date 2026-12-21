import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { avisosPendientes, marcarAviso, revisarDrive } from "@/lib/avisos-cliente";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Lo nuevo de los clientes (portal y comentarios en Drive) para avisar en la Oficina y crear la tarea.
export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  await revisarDrive(user.account_id).catch(() => 0);
  return NextResponse.json({ avisos: await avisosPendientes(user.account_id) });
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const id = String(b.id || "");
  if (!/^[\w-]{1,80}$/.test(id)) return NextResponse.json({ error: "Id no válido." }, { status: 400 });
  await marcarAviso(user.account_id, id, String(b.tarea || "").slice(0, 120));
  return NextResponse.json({ ok: true });
}
