import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { guardarClienteGmail } from "@/lib/gmail";

export const dynamic = "force-dynamic";

// Guarda el cliente OAuth de Google (tipo «Aplicación web») que usa Gmail. El secreto no vuelve a salir.
export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  let b: { client_id?: string; client_secret?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido." }, { status: 400 }); }
  const id = String(b.client_id || "").trim(), secret = String(b.client_secret || "").trim();
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)) return NextResponse.json({ error: "El ID de cliente acaba en .apps.googleusercontent.com" }, { status: 400 });
  if (secret.length < 10 || secret.length > 200 || /\s/.test(secret)) return NextResponse.json({ error: "El secreto de cliente no parece correcto." }, { status: 400 });
  await guardarClienteGmail(user.account_id, id, secret);
  return NextResponse.json({ ok: true });
}
