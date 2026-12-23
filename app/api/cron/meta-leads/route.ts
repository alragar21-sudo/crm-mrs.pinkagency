import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { importarLeadsMeta } from "@/lib/meta-leads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* La llama Vercel cada 5 minutos (vercel.json) con la cabecera de CRON_SECRET.
   Con la sesión del equipo abierta también se puede abrir a mano para traer los leads al momento. */
export async function GET(req: Request) {
  const s = process.env.CRON_SECRET;
  const cron = !!s && req.headers.get("authorization") === "Bearer " + s;
  if (!cron && !(await getTeamUser())) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  try {
    const r = await importarLeadsMeta();
    console.log("meta-leads", cron ? "automática" : "a mano", JSON.stringify(r));
    return NextResponse.json({ ok: !r.errores, ...r }, { status: r.errores ? 500 : 200 });
  } catch (e) {
    console.error("meta-leads", (e as Error).message);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
