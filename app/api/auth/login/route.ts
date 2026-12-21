import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { createSession, newToken, sessionCookieOptions, verifyPassword } from "@/lib/auth";
import { ensureSchema } from "@/lib/schema";

type Row = { id: string; password_hash: string; role: string; totp_enabled: boolean };
const CHALLENGE_MINUTES = 5;

export async function POST(req: Request) {
  let email = "";
  let password = "";
  try {
    const body = await req.json();
    email = String(body.email || "").trim().toLowerCase();
    password = String(body.password || "");
  } catch {
    return NextResponse.json({ error: "Petición no válida." }, { status: 400 });
  }

  if (!email || !password) {
    return NextResponse.json({ error: "Email y contraseña son obligatorios." }, { status: 400 });
  }

  await ensureSchema();
  const rows = (await sql`
    SELECT id, password_hash, role, totp_enabled FROM crm_auth_users WHERE email = ${email} LIMIT 1
  `) as Row[];

  const user = rows[0];
  // Verificamos siempre (aunque no exista) para no filtrar qué emails están dados de alta.
  const ok = user
    ? await verifyPassword(password, user.password_hash)
    : await verifyPassword(password, "$2a$11$0000000000000000000000000000000000000000000000000000");

  if (!user || !ok) {
    return NextResponse.json({ error: "Email o contraseña incorrectos." }, { status: 401 });
  }

  // Verificación en dos pasos: solo para el equipo (role !== "cliente"), si la tienen activada.
  if (user.role !== "cliente" && user.totp_enabled) {
    await sql`DELETE FROM crm_2fa_challenges WHERE expires_at < now()`;
    const challenge = newToken();
    const expires = new Date(Date.now() + CHALLENGE_MINUTES * 60_000);
    await sql`
      INSERT INTO crm_2fa_challenges (token, user_id, expires_at) VALUES (${challenge}, ${user.id}, ${expires.toISOString()})
    `;
    return NextResponse.json({ ok: true, need2fa: true, challenge });
  }

  const token = await createSession(user.id);
  const store = await cookies();
  store.set({ ...sessionCookieOptions(req.headers.get("host")), value: token });

  // Los clientes van a su portal; el equipo, al CRM (o a la página de la que venía).
  return NextResponse.json({ ok: true, role: user.role });
}
