import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { callTool } from "@/lib/oficina-mcp";
import { enviarGmail } from "@/lib/gmail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Lo que en el prototipo eran conectores de claude.ai, aquí lo da el propio servidor:
   - «CRM Mrs. Pink»: las mismas herramientas del servidor MCP (leads, KPIs, registros).
   - «Gmail» send_message: sale desde el Gmail de la agencia (Gmail API), con el PDF adjunto.
   El resto (Meetings, ElevenLabs) no está conectado todavía. */
export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  let b: { server?: string; tool?: string; input?: Record<string, unknown> };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido." }, { status: 400 }); }
  const server = String(b.server || ""), tool = String(b.tool || ""), input = b.input || {};

  if (server === "CRM Mrs. Pink") {
    try { return NextResponse.json({ payload: await callTool(tool, input) }); }
    catch (e) { return NextResponse.json({ error: (e as Error).message, code: "tool_error" }, { status: 400 }); }
  }

  if (server === "Gmail" && tool === "send_message") {
    const to = Array.isArray(input.to) ? (input.to as unknown[]).map(String).slice(0, 5) : [];
    if (!to.length || !to.every((t) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(t))) return NextResponse.json({ error: "Email no válido.", code: "tool_error" }, { status: 400 });
    const atts = Array.isArray(input.attachments) ? (input.attachments as Array<Record<string, string>>).slice(0, 3).map((a) => ({ filename: String(a.filename || "documento.pdf"), content: String(a.content || ""), mimeType: String(a.mimeType || "application/pdf") })) : [];
    try {
      const r = await enviarGmail(user.account_id, { to, subject: String(input.subject || "").slice(0, 200), body: String(input.body || "").slice(0, 20000), attachments: atts });
      return NextResponse.json({ payload: { ok: true, id: r.id } });
    } catch (e) {
      const err = e as Error & { code?: string };
      return NextResponse.json({ error: err.message, code: err.code || "tool_error" }, { status: 400 });
    }
  }

  return NextResponse.json({ error: server + " no está conectado en tu software.", code: "server_not_connected" }, { status: 400 });
}
