import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { TOOLS, callTool } from "@/lib/oficina-mcp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Servidor MCP del CRM (transporte HTTP sin estado, JSON-RPC 2.0).
   Se añade en claude.ai como conector personalizado con la dirección
   https://<tu-dominio>/api/mcp/<MCP_SECRET>. La clave va en la ruta porque
   los conectores personalizados sin OAuth no admiten cabeceras propias:
   trátala como una contraseña y cámbiala si se filtra. */

function okToken(t: string): boolean {
  const s = process.env.MCP_SECRET || "";
  if (s.length < 24) return false;
  const a = Buffer.from(t), b = Buffer.from(s);
  return a.length === b.length && timingSafeEqual(a, b);
}

const PROTOCOL = "2025-06-18";
const rpc = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcErr = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(msg: Record<string, unknown>) {
  const id = msg.id ?? null, method = String(msg.method || "");
  const params = (msg.params || {}) as Record<string, unknown>;
  if (method === "initialize") {
    const v = String(params.protocolVersion || PROTOCOL);
    return rpc(id, {
      protocolVersion: v,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "CRM Mrs. Pink", version: "1.0.0" },
      instructions: "Datos del CRM de Mrs. Pink: leads de las landings, KPIs de cada cliente y lo que guarda la Oficina. Los datos son de clientes: no los compartas fuera.",
    });
  }
  if (method.startsWith("notifications/")) return null;
  if (method === "ping") return rpc(id, {});
  if (method === "tools/list") return rpc(id, { tools: TOOLS });
  if (method === "tools/call") {
    const name = String(params.name || "");
    try {
      const out = await callTool(name, (params.arguments || {}) as Record<string, unknown>);
      return rpc(id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out && typeof out === "object" && !Array.isArray(out) ? out : { result: out } });
    } catch (e) {
      return rpc(id, { content: [{ type: "text", text: (e as Error).message || "Error" }], isError: true });
    }
  }
  return rpcErr(id, -32601, "Método no soportado: " + method);
}

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!okToken(token)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json(rpcErr(null, -32700, "JSON no válido"), { status: 400 }); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(m as Record<string, unknown>)))).filter(Boolean);
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
  }
  const r = await handle(body as Record<string, unknown>);
  return r ? NextResponse.json(r, { headers: { "MCP-Protocol-Version": PROTOCOL } }) : new NextResponse(null, { status: 202 });
}

export async function GET() {
  return new NextResponse("Usa POST (MCP sobre HTTP).", { status: 405, headers: { Allow: "POST" } });
}
export async function DELETE() {
  return new NextResponse(null, { status: 405 });
}
