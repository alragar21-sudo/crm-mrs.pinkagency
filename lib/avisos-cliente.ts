import { sql } from "./db";
import { accessToken } from "./gmail";
import { getDoc, listCol, putDoc, type Doc } from "./plataforma";
import { driveIdDe } from "./drive";

/* Lo que dicen los clientes, para la Oficina: comentarios y aprobaciones desde su portal (pavisos)
   y comentarios nuevos en los archivos de Drive de cada cliente. */

const AGENCIA = /mrspinkagency\.com$|^alragar21@gmail\.com$|^albaramirezphoto@gmail\.com$/i;

async function archivosDeClientes(acc: string) {
  const out = new Map<string, { cli: string; nombre: string }>();
  for (const c of await listCol(acc, "pclientes")) {
    if (c.ejemplo) continue;
    for (const e of (c.entregables || []) as Doc[]) {
      const id = driveIdDe(String(e.url || ""));
      if (id) out.set(id, { cli: c.id, nombre: String(e.t || "") });
      for (const t of (e.tabs || []) as Doc[]) if (t.drive) out.set(String(t.drive), { cli: c.id, nombre: String(e.t || "") });
    }
    for (const v of Object.values((c.vis || {}) as Record<string, Doc>)) if (v && v.drive) out.set(String(v.drive), { cli: c.id, nombre: String(v.t || "") });
  }
  for (const t of await listCol(acc, "ptareas")) if (t.drive && !out.has(t.drive)) out.set(String(t.drive), { cli: t.c, nombre: String(t.t || "") });
  const of = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_tareas' AND data ? 'drive'`) as Array<{ data: Doc }>;
  for (const { data: t } of of) if (t.drive && t.c && !out.has(t.drive)) out.set(String(t.drive), { cli: t.c, nombre: String(t.t || "") });
  return out;
}

/** Mira si hay comentarios nuevos de clientes en sus archivos de Drive y deja un aviso por cada uno. */
export async function revisarDrive(acc: string): Promise<number> {
  const marca = await getDoc(acc, "pavisos", "drive-check-2");
  const ultima = String(marca?.ts || new Date(Date.now() - 3 * 864e5).toISOString());
  if (marca?.ts && Date.now() - Date.parse(marca.ts) < 4 * 60_000) return 0; // como mucho cada 4 minutos
  let token: string;
  try { token = (await accessToken(acc)).token; } catch { return 0; }
  const ahora = new Date().toISOString();
  let n = 0, leidos = 0;
  for (const [fid, f] of await archivosDeClientes(acc)) {
    const q = new URLSearchParams({ pageSize: "100", startModifiedTime: ultima, fields: "comments(id,author(displayName,emailAddress,me),content,quotedFileContent/value,createdTime,resolved,replies(id,author(displayName,me),content,createdTime))" });
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}/comments?${q}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!r.ok) continue;
    leidos++;
    const j = await r.json();
    for (const c of (j.comments || []) as Doc[]) {
      const piezas: Array<{ id: string; quien: string; texto: string; fecha: string }> = [];
      if (!c.author?.me && !AGENCIA.test(String(c.author?.emailAddress || "")) && c.createdTime > ultima && !c.resolved)
        piezas.push({ id: c.id, quien: c.author?.displayName || "El cliente", texto: c.content, fecha: c.createdTime });
      for (const rep of (c.replies || []) as Doc[])
        if (!rep.author?.me && rep.createdTime > ultima && rep.content) piezas.push({ id: c.id + "-" + rep.id, quien: rep.author?.displayName || "El cliente", texto: rep.content, fecha: rep.createdTime });
      for (const p of piezas) {
        const id = "drv-" + p.id.replace(/[^\w-]/g, "").slice(0, 70);
        if (await getDoc(acc, "pavisos", id)) continue;
        await putDoc(acc, "pavisos", id, {
          id, t: "drive", c: f.cli, ts: p.fecha, r: false, drive: fid, archivo: f.nombre,
          x: `${p.quien} comentó en «${f.nombre}»: «${String(p.texto).slice(0, 400)}»` + (c.quotedFileContent?.value ? ` (sobre «${String(c.quotedFileContent.value).slice(0, 120)}»)` : ""),
        });
        n++;
      }
    }
  }
  if (leidos) await putDoc(acc, "pavisos", "drive-check-2", { id: "drive-check-2", ts: ahora });
  return n;
}

/** Avisos de clientes que la Oficina todavía no ha convertido en notificación y tarea. */
export async function avisosPendientes(acc: string) {
  const L = await listCol(acc, "pavisos");
  return L.filter((a) => !String(a.id).startsWith("drive-check") && !a.oficina && ["coment", "aprob", "acceso", "drive"].includes(a.t) && Date.parse(a.ts) > Date.now() - 30 * 864e5)
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
}

export async function marcarAviso(acc: string, id: string, tarea: string) {
  const a = await getDoc(acc, "pavisos", id);
  if (!a) return;
  a.oficina = tarea || "visto";
  await putDoc(acc, "pavisos", id, a);
}
