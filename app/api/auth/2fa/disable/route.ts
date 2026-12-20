import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";
import { verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

type Row = { totp_secret: string | null; totp_enabled: boolean };

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = String(body?.code || "");

  const rows = (await sql`SELECT totp_secret, totp_enabled FROM crm_auth_users WHERE id = ${user.id}`) as Row[];
  const row = rows[0];
  if (!row?.totp_enabled) return NextResponse.json({ error: "No tienes activada la verificación en dos pasos." }, { status: 400 });
  if (!row.totp_secret || !verifyTotp(row.totp_secret, code)) {
    return NextResponse.json({ error: "Código no válido." }, { status: 400 });
  }

  await sql`UPDATE crm_auth_users SET totp_enabled = false, totp_secret = null WHERE id = ${user.id}`;
  return NextResponse.json({ ok: true });
}
