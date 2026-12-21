import { sql } from "./db";
import { accessToken } from "./gmail";

/* Reuniones con los clientes, leídas del Google Calendar de la agencia (la misma cuenta que Gmail,
   con permiso de solo lectura). Cada evento se asigna a un cliente por los emails de los invitados
   (los del portal y el del cliente) o por su nombre en el título. */

export type Reunion = { id: string; cli: string; t: string; ini: string; fin: string; meet: string; link?: string };

const BASE: Record<string, string> = { nuc: "NUC components", ohana: "Ohana Diving" };
const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

async function clientes(acc: string) {
  const out = new Map<string, { nombre: string; emails: Set<string>; claves: string[] }>();
  const add = (id: string, nombre: string) => { if (!out.has(id)) out.set(id, { nombre, emails: new Set(), claves: [] }); return out.get(id)!; };
  for (const [id, n] of Object.entries(BASE)) add(id, n);
  const rows = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_clientes'`) as Array<{ id: string; data: Record<string, unknown> }>;
  for (const r of rows) {
    if (r.data.archivado) { out.delete(r.id); continue; }
    const base = (r.data.base || {}) as Record<string, unknown>;
    const c = add(r.id, String(r.data.name || base.name || BASE[r.id] || r.id));
    const em = String(r.data.email || base.email || "").toLowerCase();
    if (em) c.emails.add(em);
  }
  const us = (await sql`SELECT email, cliente_id FROM crm_auth_users WHERE account_id = ${acc} AND role = 'cliente'`) as Array<{ email: string; cliente_id: string }>;
  for (const u of us) out.get(u.cliente_id)?.emails.add(u.email.toLowerCase());
  for (const [id, c] of out) {
    const w = norm(c.nombre).split(/[^a-z0-9]+/).filter((x) => x.length >= 3 && !["the", "los", "las", "del", "components", "estudio", "clinica"].includes(x));
    c.claves = [...new Set([norm(id), w[0]].filter(Boolean) as string[])];
  }
  return out;
}

export async function reunionesCalendario(acc: string, opts: { cliente?: string; dias?: number } = {}): Promise<{ ok: boolean; motivo?: string; reuniones: Reunion[] }> {
  let token: string;
  try { token = (await accessToken(acc)).token; } catch { return { ok: false, motivo: "sin_google", reuniones: [] }; }
  const ahora = Date.now(), dias = opts.dias || 90;
  const q = new URLSearchParams({
    singleEvents: "true", orderBy: "startTime", maxResults: "250",
    timeMin: new Date(ahora - dias * 864e5).toISOString(), timeMax: new Date(ahora + 70 * 864e5).toISOString(),
  });
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (r.status === 403 || r.status === 401) return { ok: false, motivo: "sin_permiso", reuniones: [] };
  if (!r.ok) return { ok: false, motivo: "error", reuniones: [] };
  const j = await r.json();
  const cs = await clientes(acc);
  const out: Reunion[] = [];
  for (const ev of (j.items || []) as Array<Record<string, any>>) {
    if (ev.status === "cancelled" || !ev.start?.dateTime) continue;
    const titulo = String(ev.summary || "");
    const emails = new Set(((ev.attendees || []) as Array<{ email?: string }>).map((a) => String(a.email || "").toLowerCase()));
    let cli = "";
    for (const [id, c] of cs) if ([...c.emails].some((e) => emails.has(e))) { cli = id; break; }
    if (!cli) {
      const t = " " + norm(titulo) + " ";
      for (const [id, c] of cs) if (c.claves.some((k) => new RegExp(`[^a-z0-9]${k}[^a-z0-9]`).test(t))) { cli = id; break; }
    }
    if (!cli || (opts.cliente && cli !== opts.cliente)) continue;
    if (out.some((x) => x.cli === cli && x.ini === String(ev.start.dateTime))) continue; // dos series a la misma hora
    out.push({
      id: String(ev.id), cli, t: titulo.trim() || "Reunión",
      ini: String(ev.start.dateTime), fin: String(ev.end?.dateTime || ev.start.dateTime),
      meet: String(ev.hangoutLink || ev.conferenceData?.entryPoints?.find((p: { entryPointType?: string }) => p.entryPointType === "video")?.uri || ""),
      link: String(ev.htmlLink || ""),
    });
  }
  return { ok: true, reuniones: out };
}
