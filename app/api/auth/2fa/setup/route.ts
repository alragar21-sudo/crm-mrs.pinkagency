import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";
import { generateTotpSecret, otpauthUrl } from "@/lib/totp";

export const dynamic = "force-dynamic";

// Genera un secreto nuevo (sin activarlo todavía). Se activa en /api/auth/2fa/enable
// tras confirmar un código, para no dejar a nadie fuera por un secreto mal escaneado.
export async function POST() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const secret = generateTotpSecret();
  await sql`UPDATE crm_auth_users SET totp_secret = ${secret}, totp_enabled = false WHERE id = ${user.id}`;

  return NextResponse.json({ secret, otpauth: otpauthUrl(user.email, secret) });
}
