import { NextResponse } from "next/server";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { getDoc } from "@/lib/plataforma";
import { stripeClient, stripeEsPrueba } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// Facturas reales de Stripe del cliente (modo de prueba hasta que Alba ponga la clave real).
// El cliente del portal se identifica en la ficha pclientes por el campo stripe_customer_id,
// que el equipo rellena a mano desde el CRM (PUT /api/plataforma/pclientes/<id>).
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const url = new URL(req.url);
  const clienteId = isClienteUser(user) ? user.cliente_id || "" : url.searchParams.get("cliente") || "";
  if (!clienteId) return NextResponse.json({ error: "Falta el cliente." }, { status: 400 });

  const cliente = await getDoc(user.account_id, "pclientes", clienteId);
  if (!cliente) return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });

  const stripe = stripeClient();
  if (!stripe) return NextResponse.json({ conectado: false, motivo: "Stripe no está configurado todavía." });

  const customerId = cliente.stripe_customer_id as string | undefined;
  if (!customerId) return NextResponse.json({ conectado: false, motivo: "Este cliente aún no tiene cuenta de Stripe." });

  const invoices = await stripe.invoices.list({ customer: customerId, limit: 12 });
  return NextResponse.json({
    conectado: true,
    prueba: stripeEsPrueba(),
    facturas: invoices.data.map((f) => ({
      id: f.id,
      importe: (f.amount_paid || f.amount_due || 0) / 100,
      moneda: f.currency,
      estado: f.status,
      fecha: f.status_transitions?.paid_at ? new Date(f.status_transitions.paid_at * 1000).toISOString() : new Date((f.created || 0) * 1000).toISOString(),
      url: f.hosted_invoice_url || null,
      pdf: f.invoice_pdf || null,
    })),
  });
}
