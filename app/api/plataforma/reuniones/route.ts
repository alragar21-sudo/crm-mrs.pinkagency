import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { reunionesCalendario } from "@/lib/calendario";

export const dynamic = "force-dynamic";

// Reuniones de un cliente para su portal. Un usuario del cliente solo ve las suyas (filtrado en el servidor).
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const pedido = new URL(req.url).searchParams.get("cliente") || "";
  const cliente = user.role === "cliente" ? String(user.cliente_id || "") : pedido;
  if (!cliente) return NextResponse.json({ ok: true, reuniones: [] });
  const r = await reunionesCalendario(user.account_id, { cliente, dias: 120 });
  // Al cliente no le pasamos el enlace interno del calendario de la agencia.
  return NextResponse.json({ ok: r.ok, reuniones: r.reuniones.map(({ link, ...x }) => (user.role === "cliente" ? x : { ...x, link })) });
}
