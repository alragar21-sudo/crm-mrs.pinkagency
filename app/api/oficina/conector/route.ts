import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* La dirección del conector «Oficina Mrs. Pink» para añadirlo en claude.ai.
   Lleva la clave en la ruta: solo la ve el equipo, dentro de Ajustes. */
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const s = process.env.MCP_SECRET || "";
  if (s.length < 24) return NextResponse.json({ listo: false });
  const u = new URL(req.url);
  return NextResponse.json({ listo: true, url: `${u.protocol}//${u.host}/api/mcp/${s}` });
}
