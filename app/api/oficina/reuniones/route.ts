import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { reunionesCalendario } from "@/lib/calendario";

export const dynamic = "force-dynamic";

// Reuniones con clientes del Google Calendar de la agencia, para la Oficina.
export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  return NextResponse.json(await reunionesCalendario(user.account_id));
}
