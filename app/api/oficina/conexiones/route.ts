import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getTeamUser } from "@/lib/auth";
import { borrarCon, guardarCon, leerCon, llamarHerramienta, probar, type Con } from "@/lib/mcp-remoto";
import { sincronizarCliente } from "@/lib/sync-crm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Alta, prueba y baja de las conexiones MCP de cada cliente.
   La clave que se escribe aquí se guarda en el servidor y nunca se devuelve al navegador. */
const ID = /^[a-z0-9]{6,24}$/, CLI = /^[a-z0-9_-]{1,40}$/, HEADER = /^[A-Za-z0-9-]{1,60}$/;

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const acc = user.account_id;
  let b: Record<string, string> & { args?: Record<string, unknown> };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido." }, { status: 400 }); }
  const accion = String(b.accion || "");

  if (accion === "guardar") {
    const id = b.id && ID.test(b.id) ? b.id : randomBytes(6).toString("hex");
    const prev = await leerCon(acc, id);
    let url: URL;
    try { url = new URL(String(b.url || "").trim()); } catch { return NextResponse.json({ error: "La dirección del servidor MCP no es válida." }, { status: 400 }); }
    if (url.protocol !== "https:") return NextResponse.json({ error: "La dirección tiene que empezar por https://" }, { status: 400 });
    if (!CLI.test(String(b.cli || ""))) return NextResponse.json({ error: "Cliente no válido." }, { status: 400 });
    const auth = (["oauth", "token", "none"].includes(b.auth) ? b.auth : "oauth") as Con["auth"];
    const header = b.header && HEADER.test(b.header) ? b.header : undefined;
    const c: Con = {
      ...(prev || {}), id, cli: b.cli, n: String(b.n || url.hostname).slice(0, 80), url: url.toString(), auth, header,
      valor: auth === "token" ? (String(b.valor || "").trim() || prev?.valor || "") : undefined,
      oauth: prev && prev.url === url.toString() ? prev.oauth : undefined,
    };
    // OAuth con una app propia del proveedor (Meta, por ejemplo): ID de la app y clave secreta puestos a mano.
    const appId = String(b.app_id || "").trim(), appSecret = String(b.app_secret || "").trim();
    if (auth === "oauth" && appId) {
      if (!/^[\w.-]{3,200}$/.test(appId)) return NextResponse.json({ error: "El ID de la app no es válido." }, { status: 400 });
      const mismo = c.oauth?.manual && c.oauth.client_id === appId;
      c.oauth = { ...(mismo ? c.oauth : {}), manual: true, client_id: appId, client_secret: appSecret || (mismo ? c.oauth?.client_secret : undefined) };
    }
    if (auth === "token" && !c.valor) return NextResponse.json({ error: "Falta la clave." }, { status: 400 });
    await guardarCon(acc, c);
    const r = await probar(acc, c);
    await sincronizarCliente(acc, c.cli).catch(() => null);
    return NextResponse.json({ id, ...r });
  }

  const c = b.id && ID.test(b.id) ? await leerCon(acc, b.id) : null;
  if (!c) return NextResponse.json({ error: "Conexión no encontrada." }, { status: 404 });
  if (accion === "probar") { const r = await probar(acc, c); await sincronizarCliente(acc, c.cli).catch(() => null); return NextResponse.json({ id: c.id, ...r }); }
  if (accion === "borrar") { await borrarCon(acc, c.id); await sincronizarCliente(acc, c.cli).catch(() => null); return NextResponse.json({ ok: true }); }
  if (accion === "herramienta") {
    const t = (c.tools || []).find((x) => x.name === b.tool);
    if (!t) return NextResponse.json({ error: "Herramienta no encontrada." }, { status: 400 });
    if (!t.lectura) return NextResponse.json({ error: "Esta herramienta cambia cosas en la cuenta del cliente: úsala desde la propia plataforma." }, { status: 400 });
    try { return NextResponse.json({ texto: await llamarHerramienta(acc, c, t.name, b.args || {}) }); }
    catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
  }
  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}
