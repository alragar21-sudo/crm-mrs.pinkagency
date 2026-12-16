import { NextResponse } from "next/server";
import { getTeamUser, hashPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { uid } from "@/lib/account";
import { getDoc } from "@/lib/plataforma";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function password(): string {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = new Uint8Array(14);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join("");
}

// Da acceso al portal a una persona del cliente. La contraseña se enseña una sola vez.
export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const cliente = String(body.cliente || "");
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Email no válido." }, { status: 400 });
  if (!(await getDoc(user.account_id, "pclientes", cliente))) {
    return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
  }
  const exists = (await sql`SELECT 1 FROM crm_auth_users WHERE email = ${email} LIMIT 1`) as unknown[];
  if (exists.length) return NextResponse.json({ error: "Ese email ya tiene usuario." }, { status: 409 });
  const pass = password();
  await sql`
    INSERT INTO crm_auth_users (id, account_id, email, password_hash, role, cliente_id)
    VALUES (${uid("u")}, ${user.account_id}, ${email}, ${await hashPassword(pass)}, 'cliente', ${cliente})
  `;
  return NextResponse.json({ email, password: pass });
}

// Quita el acceso al portal (solo usuarios de cliente; cierra también sus sesiones).
export async function DELETE(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const email = String(new URL(req.url).searchParams.get("email") || "").trim().toLowerCase();
  await sql`
    DELETE FROM crm_auth_users
    WHERE email = ${email} AND role = 'cliente' AND account_id = ${user.account_id}
  `;
  return NextResponse.json({ ok: true });
}
