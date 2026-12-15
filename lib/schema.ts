import { sql } from "./db";

// Cambios de esquema que hacen falta para la plataforma. Se aplican solos la
// primera vez que el servidor arranca, para no depender de lanzar la migración a mano.
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      // Usuarios del portal: role = 'cliente' y cliente_id = id del cliente que pueden ver.
      await sql`ALTER TABLE crm_auth_users ADD COLUMN IF NOT EXISTS cliente_id text`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}
