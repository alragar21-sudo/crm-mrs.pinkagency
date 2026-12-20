import { NextResponse } from "next/server";
import { esCron } from "@/lib/cron";
import { DEFAULT_ACCOUNT_ID } from "@/lib/account";
import { listCol, pendientesDe, notificarCliente } from "@/lib/plataforma";
import { findSub } from "@/lib/crm-metrics";

export const dynamic = "force-dynamic";

const EN_DOS_DIAS = () => new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

// Cron diario (vercel.json): avisa al cliente de los pendientes que vencen en 2 días.
export async function GET(req: Request) {
  if (!esCron(req)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const acc = DEFAULT_ACCOUNT_ID;
  const limite = EN_DOS_DIAS();
  const clientes = await listCol(acc, "pclientes");
  let avisados = 0;
  for (const c of clientes) {
    const sub = await findSub(acc, c.name, c.id);
    if (!sub) continue;
    const pend = (await pendientesDe(acc, String(sub.id))).filter((p) => p.estado === "pendiente" && String(p.limite || "").slice(0, 10) === limite);
    if (!pend.length) continue;
    await notificarCliente(
      acc,
      c,
      "pendiente",
      `<p>Tenéis ${pend.length === 1 ? "un pendiente que vence" : pend.length + " pendientes que vencen"} pasado mañana:</p><ul>${pend.map((p) => `<li>${String(p.titulo || "")}</li>`).join("")}</ul>`,
    );
    avisados++;
  }
  return NextResponse.json({ ok: true, clientesAvisados: avisados });
}
