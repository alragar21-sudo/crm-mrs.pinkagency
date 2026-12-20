import { sql } from "./db";

// Cambios de esquema que hacen falta para la plataforma. Se aplican solos la
// primera vez que el servidor arranca, para no depender de lanzar la migración a mano.
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      // Usuarios del portal: role = 'cliente' y cliente_id = id del cliente que pueden ver.
      await sql`ALTER TABLE crm_auth_users ADD COLUMN IF NOT EXISTS cliente_id text`;
      // IP del lead, para limitar peticiones al webhook por IP.
      await sql`ALTER TABLE crm_inbound_events ADD COLUMN IF NOT EXISTS ip text`;
      await sql`CREATE INDEX IF NOT EXISTS crm_inbound_events_ip_created_idx ON crm_inbound_events (ip, created_at)`;
      // Verificación en dos pasos (TOTP) del login de equipo.
      await sql`ALTER TABLE crm_auth_users ADD COLUMN IF NOT EXISTS totp_secret text`;
      await sql`ALTER TABLE crm_auth_users ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false`;
      await sql`
        CREATE TABLE IF NOT EXISTS crm_2fa_challenges (
          token      text PRIMARY KEY,
          user_id    text NOT NULL,
          expires_at timestamptz NOT NULL
        )
      `;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}
