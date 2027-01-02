import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getDoc, listCol, putDoc } from "@/lib/plataforma";
import { enviarGmail } from "@/lib/gmail";
import { leadAlCRM, SUB_AGENCIA } from "@/lib/leads-crm";
import { crearSubcuenta, sincronizarCliente, subcuentas } from "@/lib/sync-crm";

export const dynamic = "force-dynamic";

/* Configuración de un cliente en la Oficina: su subcuenta del CRM y la sincronización. */
const CLI = /^[a-z0-9_-]{1,40}$/;

async function setSub(acc: string, cli: string, sub: string) {
  const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_clientes' AND id = ${cli}`) as Array<{ data: Record<string, unknown> }>;
  const data = { ...(r[0]?.data || {}), sub };
  await sql`INSERT INTO crm_records (account_id, collection, id, data, updated_at) VALUES (${acc}, 'of_clientes', ${cli}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const acc = user.account_id;
  const b = await req.json().catch(() => ({}));
  const cli = String(b.cli || "");
  if (b.accion === "quitar-sub") {
    // Quita la subcuenta de un cliente en el CRM solo si está vacía (sin contactos ni oportunidades).
    const r = (await sql`SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_clientes' AND id = ${cli}`) as Array<{ data: Record<string, unknown> }>;
    const sub = String(r[0]?.data?.sub || "");
    if (!sub || sub === SUB_AGENCIA) return NextResponse.json({ ok: true, sub: "" });
    const uso = (await sql`SELECT count(*)::int AS n FROM crm_records WHERE account_id = ${acc} AND collection IN ('contactos','oportunidades','citas','facturas') AND data->>'sub' = ${sub}`) as Array<{ n: number }>;
    if ((uso[0]?.n || 0) > 0) return NextResponse.json({ ok: false, motivo: "Su cuenta del CRM ya tiene contactos u oportunidades: no la borro." });
    await sql`DELETE FROM crm_records WHERE account_id = ${acc} AND collection = 'subcuentas' AND id = ${sub}`;
    await sql`UPDATE crm_records SET data = data || '{"sub":""}'::jsonb, updated_at = now() WHERE account_id = ${acc} AND collection = 'of_clientes' AND id = ${cli}`;
    return NextResponse.json({ ok: true, sub: "" });
  }
  if (b.accion === "factura-enviar") {
    // Alba envía una factura por email desde Facturación, con su PDF adjunto (Gmail conectado).
    const to = (Array.isArray(b.to) ? b.to : String(b.to || "").split(/[,;\s]+/)).map((x: unknown) => String(x).trim()).filter((x: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(x)).slice(0, 5);
    const pid = String(b.pdf || "");
    if (!to.length) return NextResponse.json({ error: "Falta un email válido." }, { status: 400 });
    if (!/^[\w-]{1,80}$/.test(pid)) return NextResponse.json({ error: "La factura no tiene PDF todavía." }, { status: 400 });
    const f = await getDoc(acc, "pfacturas", pid);
    if (!f || !f.pdf) return NextResponse.json({ error: "No encuentro el PDF de la factura." }, { status: 404 });
    try {
      const r = await enviarGmail(acc, { to, subject: String(b.asunto || "Factura · Mrs. Pink Agency").slice(0, 200), body: String(b.cuerpo || "").slice(0, 8000), attachments: [{ filename: String(f.nombre || pid + ".pdf").replace(/[^\w. -]/g, "-"), content: String(f.pdf) }] });
      return NextResponse.json({ ok: true, id: r.id });
    } catch (e) { return NextResponse.json({ error: (e as Error).message.slice(0, 300) }, { status: 502 }); }
  }
  if (b.accion === "rev-responder") {
    // Respuesta del equipo (o de una agente) a un comentario de una página de revisión del cliente.
    const rev = String(b.rev || ""), ci = Number(b.ci), x = String(b.texto || "").trim().slice(0, 1500), w = String(b.quien || "Mrs. Pink").slice(0, 60);
    if (!/^[\w-]{1,80}$/.test(rev) || !Number.isInteger(ci) || !x) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
    const r = await getDoc(acc, "previsiones", rev);
    const k = r && Array.isArray(r.coms) ? r.coms[ci] : null;
    if (!r || !k) return NextResponse.json({ error: "No encuentro ese comentario." }, { status: 404 });
    const n = new Date(), h = n.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
    (k.resp ||= []).push({ w, x, h, eq: 1 });
    await putDoc(acc, "previsiones", rev, r);
    return NextResponse.json({ ok: true });
  }
  if (b.accion === "factura-pdf") {
    // PDF de una factura de la Oficina: se guarda como las del portal (pfacturas) y solo lo ve el equipo o ese cliente.
    const fid = String(b.fid || ""), pdf = String(b.pdf || "");
    if (!/^[\w-]{1,60}$/.test(fid) || !/^[a-z0-9]{1,40}$/.test(cli)) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
    if (!/^JVBER/.test(pdf) || pdf.length > 4_000_000) return NextResponse.json({ error: "Tiene que ser un PDF de menos de 3 MB." }, { status: 400 });
    const id = "of-" + fid;
    await putDoc(acc, "pfacturas", id, { id, c: cli, nombre: String(b.nombre || id + ".pdf").slice(0, 120), pdf });
    return NextResponse.json({ ok: true, id });
  }
  if (b.accion === "portal-facturas") {
    // Lo que cada cliente ve en «Pagos» de su portal, para llevarlo a Facturación de la Oficina.
    const L = await listCol(acc, "pclientes");
    return NextResponse.json({ clientes: L.filter((c) => c && c.id && !c.ejemplo).map((c) => ({ cli: String(c.id), pagos: Array.isArray(c.pagos) ? c.pagos : [] })) });
  }
  if (b.accion === "subcuentas") return NextResponse.json({ subcuentas: await subcuentas(acc) });
  if (b.accion === "leads-crm") {
    // Pasa al CRM todos los leads de la Oficina y mueve a la subcuenta de la agencia los que entraron con «s-mrspink».
    await sql`UPDATE crm_records SET data = jsonb_set(data, '{sub}', to_jsonb(${SUB_AGENCIA}::text)), updated_at = now()
      WHERE account_id = ${acc} AND collection IN ('contactos','oportunidades','citas','tareas') AND data->>'sub' = 's-mrspink'`;
    const rows = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${acc} AND collection = 'of_prospectos'`) as Array<{ id: string; data: Record<string, unknown> }>;
    let n = 0;
    for (const r of rows) if (await leadAlCRM(acc, r.id, r.data).catch(() => "")) n++;
    return NextResponse.json({ ok: true, leads: n });
  }
  if (!CLI.test(cli)) return NextResponse.json({ error: "Cliente no válido." }, { status: 400 });
  if (b.accion === "vincular") {
    const sub = String(b.sub || "");
    if (sub && !(await subcuentas(acc)).some((s) => s.id === sub)) return NextResponse.json({ error: "Subcuenta no encontrada." }, { status: 404 });
    await setSub(acc, cli, sub);
    return NextResponse.json(sub ? await sincronizarCliente(acc, cli) : { ok: true });
  }
  if (b.accion === "crear-sub") {
    const nombre = String(b.nombre || "").trim().slice(0, 80);
    if (!nombre) return NextResponse.json({ error: "Falta el nombre." }, { status: 400 });
    const sub = await crearSubcuenta(acc, { nombre, sector: String(b.sector || "").slice(0, 120), email: String(b.email || "").slice(0, 160) });
    await setSub(acc, cli, sub);
    return NextResponse.json(await sincronizarCliente(acc, cli));
  }
  if (b.accion === "sincronizar") return NextResponse.json(await sincronizarCliente(acc, cli));
  return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
}
