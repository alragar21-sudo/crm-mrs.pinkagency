import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";
import { verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

type Row = { totp_secret: string | null };

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = String(body?.code || "");

  const rows = (await sql`SELECT totp_secret FROM crm_auth_users WHERE id = ${user.id}`) as Row[];
  const secret = rows[0]?.totp_secret;
  if (!secret) return NextResponse.json({ error: "Primero genera un código en /api/auth/2fa/setup." }, { status: 400 });
  if (!verifyTotp(secret, code)) return NextResponse.json({ error: "Código no válido." }, { status: 400 });

  await sql`UPDATE crm_auth_users SET totp_enabled = true WHERE id = ${user.id}`;
  return NextResponse.json({ ok: true });
}
