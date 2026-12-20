import { NextResponse } from "next/server";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { getDoc } from "@/lib/plataforma";
import { findSub, metricasSubcuenta } from "@/lib/crm-metrics";

export const dynamic = "force-dynamic";

// KPIs reales del CRM (leads, cualificados, citas, propuestas, clientes, ingresos) para la
// vista "Evolución" del portal. Mismo cálculo que la herramienta MCP get_client_metrics.
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const url = new URL(req.url);
  const clienteId = isClienteUser(user) ? user.cliente_id || "" : url.searchParams.get("cliente") || "";
  if (!clienteId) return NextResponse.json({ error: "Falta el cliente." }, { status: 400 });

  const cliente = await getDoc(user.account_id, "pclientes", clienteId);
  if (!cliente) return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });

  const desde = url.searchParams.get("desde") || undefined;
  const hasta = url.searchParams.get("hasta") || undefined;
  const sub = await findSub(user.account_id, cliente.name as string, cliente.id as string);
  if (!sub) return NextResponse.json({ conectado: false, motivo: "Todavía no encontramos vuestra subcuenta en el CRM." });

  const metricas = await metricasSubcuenta(user.account_id, sub, desde, hasta);
  return NextResponse.json({ conectado: true, ...metricas });
}
