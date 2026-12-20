import { NextResponse } from "next/server";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { getDoc } from "@/lib/plataforma";
import { stripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// El cliente paga una factura abierta de Stripe desde el portal: abrimos su página de
// pago segura (modo de prueba hasta que Alba ponga la clave real en Vercel).
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || !isClienteUser(user) || !user.cliente_id) {
    return NextResponse.json({ error: "Solo desde el portal del cliente." }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { factura?: unknown } | null;
  const facturaId = typeof body?.factura === "string" ? body.factura : "";
  if (!facturaId) return NextResponse.json({ error: "Falta la factura." }, { status: 400 });

  const cliente = await getDoc(user.account_id, "pclientes", user.cliente_id);
  const customerId = cliente?.stripe_customer_id as string | undefined;
  if (!customerId) return NextResponse.json({ error: "Este cliente aún no tiene cuenta de Stripe." }, { status: 400 });

  const stripe = stripeClient();
  if (!stripe) return NextResponse.json({ error: "Stripe no está configurado todavía." }, { status: 503 });

  const factura = await stripe.invoices.retrieve(facturaId);
  if (factura.customer !== customerId) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });
  if (!factura.hosted_invoice_url) return NextResponse.json({ error: "Esta factura no se puede pagar online." }, { status: 400 });

  return NextResponse.json({ url: factura.hosted_invoice_url });
}
