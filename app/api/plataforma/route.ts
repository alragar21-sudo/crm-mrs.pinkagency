import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { estado } from "@/lib/plataforma";

export const dynamic = "force-dynamic";

// Estado de la plataforma. La agencia lo recibe entero; un cliente, solo lo suyo.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  return NextResponse.json(await estado(user), { headers: { "Cache-Control": "no-store" } });
}
