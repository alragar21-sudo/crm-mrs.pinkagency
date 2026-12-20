import Stripe from "stripe";

// Cliente de Stripe perezoso: si STRIPE_SECRET_KEY no está puesta (todavía no la ha
// puesto Alba en Vercel), las rutas que lo usan devuelven "no conectado" en vez de romper.
let client: Stripe | null = null;

export function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!client) client = new Stripe(key);
  return client;
}

/** La clave empieza por sk_test_ en modo de prueba; cualquier otra cosa se trata como real. */
export function stripeEsPrueba(): boolean {
  return (process.env.STRIPE_SECRET_KEY || "").startsWith("sk_test_");
}
