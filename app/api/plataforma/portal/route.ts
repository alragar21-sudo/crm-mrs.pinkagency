import { NextResponse } from "next/server";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { accionPortal, PortalError } from "@/lib/plataforma";

export const dynamic = "force-dynamic";

// Acciones del portal del cliente. Devuelve su estado actualizado.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || !isClienteUser(user)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido." }, { status: 400 });
  }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  try {
    return NextResponse.json(await accionPortal(user, body || {}, ip));
  } catch (e) {
    if (e instanceof PortalError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
