import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { DEFAULT_ACCOUNT_ID, uid } from "@/lib/account";
import { ensureSchema } from "@/lib/schema";
import { subAgencia } from "@/lib/leads-crm";

export const dynamic = "force-dynamic";

const LIMITE_POR_HORA = 10;
const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";

/* Webhook para captar leads de formularios y landings.
   Dos formas de llamarlo:
   1. Desde un servidor o una herramienta (Zapier, Make, WordPress): POST con ?token=WEBHOOK_SECRET
      o cabecera x-webhook-token, y el campo "sub" con la subcuenta destino.
   2. Desde el navegador en las webs de LEAD_ORIGINS (por ejemplo https://mrspinkagency.com):
      sin token, y el lead entra siempre en la subcuenta de la agencia (LEAD_SUB, por defecto s-mrspink-agency; «s-mrspink» se lee como la de la agencia).
      Nunca pongas WEBHOOK_SECRET en el código de una web: lo vería cualquiera.
   Campos: nombre, email, tel, empresa, web, landing, respuestas {pregunta: respuesta}, cita (fecha y hora),
   etiquetas, notas, y los utm de la visita (utm_campaign → campaña, utm_term → conjunto, utm_content → anuncio)
   para saber de qué anuncio viene. "website" es un campo trampa para bots: si viene relleno, se ignora el envío. */

const ORIGINS = () => (process.env.LEAD_ORIGINS || "https://mrspinkagency.com,https://www.mrspinkagency.com").split(",").map((s) => s.trim()).filter(Boolean);
const cors = (origin: string | null): Record<string, string> =>
  origin && ORIGINS().includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
    : {};
const str = (v: unknown, n = 300) => String(v ?? "").trim().slice(0, n);

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: cors(req.headers.get("origin")) });
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const origin = req.headers.get("origin");
  const headers = cors(origin);
  const token = url.searchParams.get("token") || req.headers.get("x-webhook-token") || "";
  const secret = process.env.WEBHOOK_SECRET;
  const conToken = !!secret && token === secret;
  const desdeWeb = !!origin && ORIGINS().includes(origin);

  if (!conToken && !desdeWeb) {
    return NextResponse.json({ error: secret ? "Token no válido." : "Webhook no configurado (falta WEBHOOK_SECRET)." }, { status: secret ? 401 : 503, headers });
  }

  const ip = clientIp(req);
  // Con token (servidor de la web) no se limita por IP: todas las peticiones llegan desde la misma IP de Vercel.
  if (ip && !conToken) {
    await ensureSchema();
    const [{ count }] = (await sql`
      SELECT count(*)::int AS count FROM crm_inbound_events
      WHERE source = 'form' AND ip = ${ip} AND created_at > now() - interval '1 hour'
    `) as Array<{ count: number }>;
    if (count >= LIMITE_POR_HORA) {
      return NextResponse.json({ error: "Demasiadas peticiones. Inténtalo más tarde." }, { status: 429, headers: { ...headers, "Retry-After": "3600" } });
    }
  }

  let payload: Record<string, unknown>;
  try {
    const ct = req.headers.get("content-type") || "";
    payload = ct.includes("application/json") ? await req.json() : Object.fromEntries((await req.formData()).entries());
  } catch {
    return NextResponse.json({ error: "Datos no válidos." }, { status: 400, headers });
  }
  if (str(payload.website)) return NextResponse.json({ ok: true }, { headers }); // trampa para bots

  const sub = subAgencia(desdeWeb && !conToken ? process.env.LEAD_SUB || "" : str(payload.sub, 60));
  const nombre = str(payload.nombre || payload.name, 120);
  if (!sub) return NextResponse.json({ error: 'Falta "sub" (subcuenta destino).' }, { status: 400, headers });
  if (!nombre) return NextResponse.json({ error: 'Falta "nombre".' }, { status: 400, headers });

  let respuestas: Record<string, string> = {};
  const r = payload.respuestas;
  if (r && typeof r === "object" && !Array.isArray(r)) {
    respuestas = Object.fromEntries(Object.entries(r as Record<string, unknown>).slice(0, 20).map(([k, v]) => [str(k, 200), str(v, 500)]));
  } else if (typeof r === "string") {
    try { const o = JSON.parse(r); if (o && typeof o === "object") respuestas = Object.fromEntries(Object.entries(o).slice(0, 20).map(([k, v]) => [str(k, 200), str(v, 500)])); } catch { /* texto libre */ respuestas = { Respuestas: str(r, 1000) }; }
  }

  const accountId = DEFAULT_ACCOUNT_ID;
  const email = str(payload.email, 160).toLowerCase();
  // Si ya escribió antes (por ejemplo, dejó los datos sin reservar y luego reservó), se actualiza el mismo contacto.
  const prev = email
    ? ((await sql`SELECT id, data FROM crm_records WHERE account_id = ${accountId} AND collection = 'contactos'
        AND data->>'sub' = ${sub} AND lower(data->>'email') = ${email} ORDER BY updated_at DESC LIMIT 1`) as Array<{ id: string; data: Record<string, unknown> }>)[0]
    : undefined;
  const id = prev?.id || uid("c");
  const landing = str(payload.landing || payload.pagina || "", 120).replace(/^https?:\/\/[^/]+\//, "").replace(/\/$/, "");
  const cita = str(payload.cita, 40);
  const ahora = new Date().toISOString();
  const old = (prev?.data || {}) as Record<string, any>;
  const contacto = {
    ...old,
    id, sub, nombre,
    email: str(payload.email, 160) || old.email || "", tel: str(payload.tel || payload.telefono || payload.phone, 40) || old.tel || "",
    empresa: str(payload.empresa || payload.company, 160) || old.empresa || "", web: str(payload.web, 200) || old.web || "",
    campana: str(payload.utm_campaign || payload.campana, 200) || old.campana || "",
    conjunto: str(payload.utm_term || payload.conjunto, 200) || old.conjunto || "",
    anuncio: str(payload.utm_content || payload.anuncio, 200) || old.anuncio || "",
    landing: landing || old.landing || "", respuestas: { ...(old.respuestas || {}), ...respuestas }, cita: cita || old.cita || "",
    etiquetas: Array.from(new Set([...(Array.isArray(old.etiquetas) ? old.etiquetas : []), ...(Array.isArray(payload.etiquetas) ? (payload.etiquetas as unknown[]).map((e) => str(e, 40)).slice(0, 10) : landing ? [landing] : [])])),
    fuente: old.fuente || str(payload.fuente || (landing ? "Formulario web · " + landing : "Formulario web"), 80),
    notas: str(payload.notas, 2000) || old.notas || "",
    creado: old.creado || ahora,
    actualizado: ahora,
  };

  await sql`
    INSERT INTO crm_inbound_events (id, account_id, source, payload, ip)
    VALUES (${uid("ev")}, ${accountId}, ${"form"}, ${JSON.stringify(payload)}::jsonb, ${ip || null})
  `.catch(() => null);
  await setDoc(accountId, "contactos", id, contacto);
  // Todos los leads van al pipeline: con reserva, en «El Desayuno reservado»; sin reserva, en «Lead».
  const ops = (await sql`SELECT id, data FROM crm_records WHERE account_id = ${accountId} AND collection = 'oportunidades' AND data->>'contactoId' = ${id}`) as Array<{ id: string; data: Record<string, any> }>;
  const etapa = contacto.cita ? "El Desayuno reservado" : "Lead";
  if (ops.length) {
    for (const o of ops) if (cita && (o.data.etapa === "Lead" || !o.data.etapa)) await setDoc(accountId, "oportunidades", o.id, { ...o.data, etapa, actualizado: ahora });
  } else {
    await setDoc(accountId, "oportunidades", uid("o"), {
      sub, contactoId: id, titulo: "El Desayuno · " + (contacto.empresa || nombre), etapa,
      valor: 0, notas: "", creado: contacto.creado, actualizado: ahora,
    });
  }
  return NextResponse.json({ ok: true, id }, { headers });
}
