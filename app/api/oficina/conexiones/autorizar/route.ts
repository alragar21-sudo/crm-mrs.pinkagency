import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { empezarOAuth, leerCon } from "@/lib/mcp-remoto";

export const dynamic = "force-dynamic";

// Lleva a la página del proveedor para autorizar la cuenta del cliente (OAuth de MCP).
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/oficina", req.url));
  const u = new URL(req.url), id = u.searchParams.get("id") || "";
  const c = /^[a-z0-9]{6,24}$/.test(id) ? await leerCon(user.account_id, id) : null;
  if (!c) return new NextResponse("Conexión no encontrada.", { status: 404 });
  try {
    const url = await empezarOAuth(user.account_id, c, `${u.protocol}//${u.host}/api/oficina/conexiones/callback`);
    return NextResponse.redirect(url);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
