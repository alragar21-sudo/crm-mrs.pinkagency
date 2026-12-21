import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { estadoGmail } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  return NextResponse.json(await estadoGmail(user.account_id));
}
