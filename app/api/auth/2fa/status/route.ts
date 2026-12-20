import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Row = { totp_enabled: boolean };

export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const rows = (await sql`SELECT totp_enabled FROM crm_auth_users WHERE id = ${user.id}`) as Row[];
  return NextResponse.json({ enabled: !!rows[0]?.totp_enabled, email: user.email });
}
