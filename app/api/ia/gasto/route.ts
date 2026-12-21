import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { gastoIA } from "@/lib/ia";

export const dynamic = "force-dynamic";

// Gasto de la API de Claude este mes, para enseñarlo en el CRM.
export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  return NextResponse.json(await gastoIA(user.account_id));
}
