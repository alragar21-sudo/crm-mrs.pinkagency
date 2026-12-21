import type Anthropic from "@anthropic-ai/sdk";
import { accessToken } from "./gmail";

/* Leer un archivo de Google Drive y los comentarios que han dejado en él, para que las agentes
   puedan trabajar sobre él (con la cuenta de Google de la agencia, solo lectura). */

export type Comentario = { autor: string; texto: string; cita?: string; ancla?: string; resuelto: boolean; respuestas: string[]; fecha: string };
export type ArchivoDrive = { id: string; nombre: string; mime: string; enlace: string; adjunto?: Anthropic.ContentBlockParam; texto?: string; comentarios: Comentario[]; aviso?: string };

export const driveIdDe = (u: string) => (/\/d\/([\w-]{20,})/.exec(u) || /[?&]id=([\w-]{20,})/.exec(u) || /^([\w-]{20,})$/.exec(u.trim()) || [])[1] || "";

const MAX_PDF = 25 * 1024 * 1024, MAX_IMG = 4.5 * 1024 * 1024;

export async function leerDrive(acc: string, fileId: string): Promise<ArchivoDrive> {
  const { token } = await accessToken(acc);
  const H = { Authorization: `Bearer ${token}` };
  const g = async (u: string) => {
    const r = await fetch(u, { headers: H, cache: "no-store" });
    if (r.status === 403 || r.status === 401) { const t = (await r.text()).slice(0, 200); throw Object.assign(new Error("Google no deja leer Drive (" + r.status + "): " + t), { code: "sin_permiso" }); }
    if (r.status === 404) throw new Error("No encuentro ese archivo en el Drive de la agencia (¿está compartido con info@mrspinkagency.com?).");
    if (!r.ok) throw new Error(`Drive respondió ${r.status}.`);
    return r;
  };
  const meta = await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,size,webViewLink&supportsAllDrives=true`)).json();
  const out: ArchivoDrive = { id: fileId, nombre: meta.name, mime: meta.mimeType, enlace: meta.webViewLink, comentarios: [] };
  const size = Number(meta.size || 0);
  try {
    if (meta.mimeType === "application/pdf") {
      if (size > MAX_PDF) out.aviso = "El PDF pesa demasiado para leerlo entero.";
      else {
        const b = Buffer.from(await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`)).arrayBuffer());
        out.adjunto = { type: "document", source: { type: "base64", media_type: "application/pdf", data: b.toString("base64") }, title: meta.name };
      }
    } else if (/^image\/(png|jpeg|gif|webp)$/.test(meta.mimeType)) {
      if (size > MAX_IMG) out.aviso = "La imagen pesa demasiado para verla.";
      else {
        const b = Buffer.from(await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`)).arrayBuffer());
        out.adjunto = { type: "image", source: { type: "base64", media_type: meta.mimeType, data: b.toString("base64") } };
      }
    } else if (meta.mimeType.startsWith("application/vnd.google-apps.")) {
      const t = await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`)).text();
      out.texto = t.slice(0, 60_000);
    } else if (/^text\//.test(meta.mimeType)) {
      out.texto = (await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`)).text()).slice(0, 60_000);
    } else {
      out.aviso = "Este tipo de archivo (" + meta.mimeType + ") no se puede leer; solo se ven sus comentarios.";
    }
  } catch (e) {
    if ((e as { code?: string }).code === "sin_permiso") throw e;
    out.aviso = (e as Error).message;
  }
  const c = await (await g(`https://www.googleapis.com/drive/v3/files/${fileId}/comments?pageSize=100&includeDeleted=false&fields=comments(author/displayName,content,anchor,quotedFileContent/value,resolved,createdTime,replies(author/displayName,content))`)).json();
  out.comentarios = ((c.comments || []) as Array<Record<string, any>>).map((x) => ({
    autor: String(x.author?.displayName || ""), texto: String(x.content || ""), cita: x.quotedFileContent?.value || undefined,
    ancla: x.anchor ? String(x.anchor).slice(0, 300) : undefined, resuelto: !!x.resolved, fecha: String(x.createdTime || ""),
    respuestas: ((x.replies || []) as Array<Record<string, any>>).map((r) => `${r.author?.displayName || ""}: ${r.content || ""}`),
  }));
  return out;
}
