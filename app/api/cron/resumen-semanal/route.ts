import { NextResponse } from "next/server";
import { esCron } from "@/lib/cron";
import { sql } from "@/lib/db";
import { DEFAULT_ACCOUNT_ID } from "@/lib/account";
import { listCol, pendientesDe, notificarCliente, type Doc } from "@/lib/plataforma";
import { findSub } from "@/lib/crm-metrics";

export const dynamic = "force-dynamic";

// Cron semanal, los lunes (vercel.json): lo hecho, lo que viene y lo que necesitamos de cada cliente.
export async function GET(req: Request) {
  if (!esCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const acc = DEFAULT_ACCOUNT_ID;
  const enUnaSemana = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const clientes = await listCol(acc, "pclientes");
  let enviados = 0;
  for (const c of clientes) {
    const hechas = (await sql`
      SELECT data FROM crm_records
      WHERE account_id = ${acc} AND collection = 'ptareas' AND data->>'c' = ${c.id} AND data->>'s' = 'hecha' AND updated_at > now() - interval '7 days'
    `) as Array<{ data: Doc }>;
    const pendientesTareas = (await sql`
      SELECT data FROM crm_records
      WHERE account_id = ${acc} AND collection = 'ptareas' AND data->>'c' = ${c.id} AND data->>'s' != 'hecha' AND data->>'d' <= ${enUnaSemana}
    `) as Array<{ data: Doc }>;
    const sub = await findSub(acc, c.name, c.id);
    const necesitamos = sub ? (await pendientesDe(acc, String(sub.id))).filter((p) => p.estado === "pendiente") : [];
    if (!hechas.length && !pendientesTareas.length && !necesitamos.length) continue;
    const lista = (arr: Array<{ data: Doc }>, vacio: string) =>
      arr.length ? `<ul>${arr.map((r) => `<li>${String(r.data.t || "")}</li>`).join("")}</ul>` : `<p style="opacity:.7">${vacio}</p>`;
    const cuerpo = `
      <p><b>Lo que hemos hecho esta semana</b></p>${lista(hechas, "Nada terminado esta semana.")}
      <p><b>Lo que viene</b></p>${lista(pendientesTareas, "Nada con fecha próxima.")}
      ${necesitamos.length ? `<p><b>Lo que necesitamos de vosotros</b></p><ul>${necesitamos.map((p) => `<li>${String(p.titulo || "")}</li>`).join("")}</ul>` : ""}`;
    await notificarCliente(acc, c, "semanal", cuerpo);
    enviados++;
  }
  return NextResponse.json({ ok: true, resumenesEnviados: enviados });
}
