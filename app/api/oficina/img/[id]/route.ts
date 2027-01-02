import { sql } from "@/lib/db";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* Imágenes pegadas en los comentarios de las tareas de la Oficina (guardadas en of_imagenes). Solo equipo. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getTeamUser();
  if (!user) return new Response("No autenticado", { status: 401 });
  const { id } = await ctx.params;
  if (!/^[\w-]{1,80}$/.test(id)) return new Response("Id no válido", { status: 400 });
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${user.account_id} AND collection = 'of_imagenes' AND id = ${id}`) as Array<{ data: { data?: string } }>;
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(r[0]?.data?.data || ""));
  if (!m) return new Response("No encontrada", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
