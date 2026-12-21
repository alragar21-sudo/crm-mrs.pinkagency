import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { sql } from "./db";
import { ensureSchema } from "./schema";

export const SESSION_COOKIE = "mp_session";
const SESSION_DAYS = 30;

export type AuthUser = {
  id: string;
  account_id: string;
  email: string;
  role: string;
  crm_user_id: string | null;
  cliente_id: string | null;
};

/** Los usuarios del portal de clientes tienen role "cliente": nunca entran en el CRM ni en las APIs internas. */
export const isClienteUser = (u: AuthUser) => u.role === "cliente";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 11);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createSession(userId: string): Promise<string> {
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql`
    INSERT INTO crm_sessions (token, user_id, expires_at)
    VALUES (${token}, ${userId}, ${expires.toISOString()})
  `;
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await sql`DELETE FROM crm_sessions WHERE token = ${token}`;
}

/** Devuelve el usuario autenticado a partir de la cookie, o null. */
export async function getSessionUser(): Promise<AuthUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  await ensureSchema();
  const rows = (await sql`
    SELECT u.id, u.account_id, u.email, u.role, u.crm_user_id, u.cliente_id
    FROM crm_sessions s
    JOIN crm_auth_users u ON u.id = s.user_id
    WHERE s.token = ${token} AND s.expires_at > now()
    LIMIT 1
  `) as AuthUser[];

  return rows[0] ?? null;
}

/** Usuario del equipo de la agencia (no cliente), o null. Para el CRM, los agentes y las APIs internas. */
export async function getTeamUser(): Promise<AuthUser | null> {
  const u = await getSessionUser();
  return u && !isClienteUser(u) ? u : null;
}

/** Dominio común para que la misma sesión valga en crm.mrspinkagency.com y portal.mrspinkagency.com.
 *  En vercel.app (previews) o local, se omite: ahí la cookie es solo del host exacto. */
export function cookieDomainFor(host: string | null): string | undefined {
  return host && /(^|\.)mrspinkagency\.com$/.test(host) ? ".mrspinkagency.com" : undefined;
}

export function sessionCookieOptions(host: string | null = null) {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DAYS * 86400,
    domain: cookieDomainFor(host),
  };
}
