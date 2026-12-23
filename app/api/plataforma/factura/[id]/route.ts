import { NextResponse } from "next/server";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { getDoc } from "@/lib/plataforma";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

// PDF de una factura del portal. El cliente solo puede bajar las suyas; el equipo, todas.
export async function GET(_req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const { id } = await params;
  if (!/^[\w-]{1,80}$/.test(id)) return NextResponse.json({ error: "No encontrada." }, { status: 404 });
  const f = await getDoc(user.account_id, "pfacturas", id);
  if (!f || (isClienteUser(user) && f.c !== user.cliente_id)) return NextResponse.json({ error: "No encontrada." }, { status: 404 });
  // El PDF va en la base de datos (pdf, base64) o en la carpeta privado/facturas del proyecto (archivo), que no se publica.
  const archivo = typeof f.archivo === "string" && /^[\w.-]{1,120}\.pdf$/.test(f.archivo) ? f.archivo : "";
  const bin = archivo
    ? await readFile(path.join(process.cwd(), "privado", "facturas", archivo)).catch(() => null)
    : Buffer.from(String(f.pdf || ""), "base64");
  if (!bin || !bin.length) return NextResponse.json({ error: "No encontrada." }, { status: 404 });
  const nombre = String(f.nombre || id + ".pdf").replace(/[^\w.-]/g, "-");
  return new NextResponse(bin, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
