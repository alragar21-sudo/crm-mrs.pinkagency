import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { probar, terminarOAuth } from "@/lib/mcp-remoto";
import { sincronizarCliente } from "@/lib/sync-crm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// El proveedor vuelve aquí con el permiso: se guarda el token y se comprueba la conexión.
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/oficina", req.url));
  const u = new URL(req.url), state = u.searchParams.get("state") || "", code = u.searchParams.get("code") || "";
  if (!state || !code) return new NextResponse("Permiso cancelado. Vuelve a la Oficina y pulsa «Autorizar» otra vez.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  try {
    const c = await terminarOAuth(user.account_id, state, code);
    await probar(user.account_id, c);
    await sincronizarCliente(user.account_id, c.cli).catch(() => null);
    return NextResponse.redirect(new URL(c.cli === "agencia" ? "/oficina#ajustes" : `/oficina#c-${c.cli}`, req.url));
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
