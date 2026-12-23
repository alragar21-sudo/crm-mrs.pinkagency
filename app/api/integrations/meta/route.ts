import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { buscar, conectar, ErrorMeta, estado, olvidar } from "@/lib/meta-leads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Conexión de los formularios instantáneos de Meta (Oficina → Ajustes). Solo equipo. */

export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  return NextResponse.json(await estado(user.account_id));
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (k: string) => String(b[k] || "").trim();
  try {
    if (b.accion === "buscar") return NextResponse.json({ ok: true, nuevos: await buscar(user.account_id) });
    if (b.accion === "olvidar") { await olvidar(user.account_id); return NextResponse.json({ ok: true }); }
    if (b.accion !== "conectar") return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
    if (s("app_id") && !/^\d{5,30}$/.test(s("app_id"))) return NextResponse.json({ error: "El ID de la app no es válido: son solo números." }, { status: 400 });
    // Siempre la dirección de producción: Meta no puede entrar en las vistas previas de Vercel.
    const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    return NextResponse.json(await conectar(user.account_id, prod ? "https://" + prod : new URL(req.url).origin, { app_id: s("app_id"), app_secret: s("app_secret"), token: s("token"), pagina: s("pagina") }));
  } catch (e) {
    if (!(e instanceof ErrorMeta)) console.error("meta-leads", e);
    return NextResponse.json({ error: e instanceof ErrorMeta ? e.message : "No se han podido leer los formularios de Meta." }, { status: 400 });
  }
}
