import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { createSession, sessionCookieOptions } from "@/lib/auth";
import { verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";

type Challenge = { user_id: string };
type UserRow = { id: string; role: string; totp_secret: string | null };

// Segundo paso del login de equipo: cambia el "challenge" de /api/auth/login por una sesión real.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { challenge?: unknown; code?: unknown } | null;
  const challenge = String(body?.challenge || "");
  const code = String(body?.code || "");
  if (!challenge || !code) return NextResponse.json({ error: "Faltan datos." }, { status: 400 });

  const rows = (await sql`
    SELECT user_id FROM crm_2fa_challenges WHERE token = ${challenge} AND expires_at > now()
  `) as Challenge[];
  const row = rows[0];
  if (!row) return NextResponse.json({ error: "El código ha caducado. Vuelve a entrar." }, { status: 401 });

  const users = (await sql`SELECT id, role, totp_secret FROM crm_auth_users WHERE id = ${row.user_id}`) as UserRow[];
  const user = users[0];
  if (!user?.totp_secret || !verifyTotp(user.totp_secret, code)) {
    return NextResponse.json({ error: "Código no válido." }, { status: 401 });
  }

  await sql`DELETE FROM crm_2fa_challenges WHERE token = ${challenge}`;
  const token = await createSession(user.id);
  const store = await cookies();
  store.set({ ...sessionCookieOptions(req.headers.get("host")), value: token });

  return NextResponse.json({ ok: true, role: user.role });
}
