import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { getSessionUser, isClienteUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MAX_BYTES = 20 * 1024 * 1024;

// Adjunto de un mensaje del cliente a la agencia. Requiere Vercel Blob conectado.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || !isClienteUser(user)) return NextResponse.json({ error: "Solo desde el portal del cliente." }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("archivo");
  if (!(file instanceof File)) return NextResponse.json({ error: "Falta el archivo." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "El archivo pesa demasiado (máximo 20 MB)." }, { status: 400 });

  try {
    const key = `mensajes/${user.cliente_id || "cliente"}/${Date.now()}-${file.name}`;
    const blob = await put(key, file, { access: "public", addRandomSuffix: true });
    return NextResponse.json({ url: blob.url, nombre: file.name });
  } catch {
    return NextResponse.json({ error: "No se ha podido subir el archivo. Puede que falte conectar Vercel Blob." }, { status: 503 });
  }
}
