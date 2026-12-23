import { NextResponse } from "next/server";
import { DEFAULT_ACCOUNT_ID } from "@/lib/account";
import { firmaValida, leerCfg, recibir } from "@/lib/meta-leads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Avisos de Meta cuando alguien rellena un formulario instantáneo.
   GET  = comprobación de Meta al conectar (se activa desde Oficina → Ajustes → Formularios de Meta).
   POST = lead nuevo. Solo se acepta con la firma de la app; si falla, se responde 500 y Meta reintenta. */

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const { verify } = await leerCfg(DEFAULT_ACCOUNT_ID);
  if (verify && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === verify)
    return new NextResponse(q.get("hub.challenge") || "", { headers: { "Content-Type": "text/plain" } });
  return NextResponse.json({ error: "Verificación fallida." }, { status: 403 });
}

export async function POST(req: Request) {
  const cuerpo = await req.text();
  const c = await leerCfg(DEFAULT_ACCOUNT_ID);
  if (!firmaValida(cuerpo, req.headers.get("x-hub-signature-256"), c.firma)) return NextResponse.json({ error: "Firma no válida." }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, leads: await recibir(DEFAULT_ACCOUNT_ID, c, JSON.parse(cuerpo)) });
  } catch (e) {
    console.error("meta-leads", (e as Error).message);
    return NextResponse.json({ error: "No se ha podido guardar el lead." }, { status: 500 });
  }
}
