/** Vercel añade esta cabecera sola a las llamadas de los cron jobs definidos en vercel.json. */
export function esCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}
