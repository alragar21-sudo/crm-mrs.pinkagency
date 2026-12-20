import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { crearPendientesDeMinuta, getDoc, isPCol, notificarCliente, putDoc } from "@/lib/plataforma";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ col: string; id: string }> };

// Guardado de la agencia: un documento entero (cliente, tarea, aviso o revisión). Los clientes no pueden.
export async function PUT(req: Request, { params }: Params) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const { col, id } = await params;
  if (!isPCol(col) || !/^[\w-]{1,80}$/.test(id)) {
    return NextResponse.json({ error: "Ruta no válida." }, { status: 400 });
  }
  const raw = await req.text();
  if (raw.length > 500_000) return NextResponse.json({ error: "Demasiado grande." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON no válido." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Cuerpo no válido." }, { status: 400 });
  }
  const antes = col === "ptareas" || col === "pclientes" ? await getDoc(user.account_id, col, id) : null;
  await putDoc(user.account_id, col, id, body as Record<string, unknown>);

  if (antes && col === "ptareas") {
    const despues = body as Record<string, unknown>;
    const c = antes.c ? await getDoc(user.account_id, "pclientes", String(antes.c)) : null;
    if (c) {
      if (antes.s !== "hecha" && despues.s === "hecha") {
        await notificarCliente(user.account_id, c, "hecha", `<p><b>${escHtml(String(despues.t || ""))}</b> ya está lista.</p>`);
      } else if (antes.s !== "cliente" && despues.s === "cliente") {
        await notificarCliente(user.account_id, c, "nuevo", `<p>Tenéis <b>${escHtml(String(despues.t || ""))}</b> esperando vuestra revisión.</p>`);
      }
    }
  }
  if (antes && col === "pclientes") {
    const despues = body as Record<string, unknown>;
    const minAntes = Array.isArray(antes.min) ? antes.min.length : 0;
    const minDespues = Array.isArray(despues.min) ? (despues.min as unknown[]) : [];
    if (minDespues.length > minAntes) {
      await crearPendientesDeMinuta(user.account_id, { ...despues, id }, minDespues.slice(minAntes) as Record<string, unknown>[]);
    }
  }
  return NextResponse.json({ ok: true });
}

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
