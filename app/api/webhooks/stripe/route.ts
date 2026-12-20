import { NextResponse } from "next/server";
import Stripe from "stripe";
import { stripeClient } from "@/lib/stripe";
import { DEFAULT_ACCOUNT_ID } from "@/lib/account";
import { listCol, aviso } from "@/lib/plataforma";
import { sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

const albaEmail = () => process.env.ALBA_EMAIL || "info@mrspinkagency.com";

// Webhook de Stripe (Developers → Webhooks), verificado con la firma. Avisa a Alba
// de pagos fallidos y dados de baja; el estado de cada factura ya se lee en vivo
// de Stripe en /api/plataforma/pagos, esto es solo para el aviso al momento.
export async function POST(req: Request) {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: "Stripe no está configurado." }, { status: 503 });

  const sig = req.headers.get("stripe-signature") || "";
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret);
  } catch {
    return NextResponse.json({ error: "Firma no válida." }, { status: 400 });
  }

  const acc = DEFAULT_ACCOUNT_ID;
  const clienteDe = async (customerId: string) => {
    const clientes = await listCol(acc, "pclientes");
    return clientes.find((c) => c.stripe_customer_id === customerId) || null;
  };

  if (event.type === "invoice.payment_failed") {
    const inv = event.data.object as Stripe.Invoice;
    const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer?.id;
    const c = customerId ? await clienteDe(customerId) : null;
    const importe = ((inv.amount_due || 0) / 100).toFixed(2) + " €";
    if (c) await aviso(acc, "pago", c.id, `Ha fallado un cobro de ${importe} (${c.name}).`);
    await sendEmail(albaEmail(), "Ha fallado un cobro en Stripe", `<p>Factura de ${c ? c.name : "un cliente"} por ${importe}: el cobro ha fallado.</p>`);
  } else if (event.type === "invoice.paid") {
    const inv = event.data.object as Stripe.Invoice;
    const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer?.id;
    const c = customerId ? await clienteDe(customerId) : null;
    if (c) await aviso(acc, "pago", c.id, `Pago recibido (${((inv.amount_paid || 0) / 100).toFixed(2)} €).`);
  }

  return NextResponse.json({ ok: true });
}
