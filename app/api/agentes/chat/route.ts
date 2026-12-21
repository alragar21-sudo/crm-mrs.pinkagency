import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { uid } from "@/lib/account";
import { setDoc } from "@/lib/records";
import { AREAS, ag, af, areaOf, equipoSystemPrompt } from "@/lib/agentes";
import { pedirIA, LimiteIA } from "@/lib/ia";

export const dynamic = "force-dynamic";

type Doc = Record<string, unknown>;

const RESPUESTA_SCHEMA = {
  type: "object",
  properties: {
    respuestas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          agente: { type: "string", description: "Nombre de la agente que responde, por ejemplo Olivia." },
          texto: { type: "string" },
          tarea: {
            anyOf: [
              { type: "null" },
              {
                type: "object",
                properties: {
                  area: { type: "string", enum: AREAS as unknown as string[] },
                  cliente: { type: "string", description: "Id de la subcuenta del cliente." },
                  titulo: { type: "string" },
                },
                required: ["area", "cliente", "titulo"],
                additionalProperties: false,
              },
            ],
          },
        },
        required: ["agente", "texto", "tarea"],
        additionalProperties: false,
      },
      maxItems: 3,
    },
  },
  required: ["respuestas"],
  additionalProperties: false,
};

async function col(accountId: string, collection: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${accountId} AND collection = ${collection} ORDER BY updated_at ASC
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}

export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Falta configurar ANTHROPIC_API_KEY." }, { status: 500 });
  }

  let body: { mensaje?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON no válido." }, { status: 400 });
  }
  const mensaje = String(body.mensaje || "").trim().slice(0, 2000);
  if (!mensaje) return NextResponse.json({ error: "Falta el mensaje." }, { status: 400 });

  const accountId = user.account_id;
  const ahora = new Date().toISOString();

  // Guarda el mensaje de Alba antes de llamar al modelo, para no perderlo si la llamada falla.
  const albaId = uid("ac");
  await setDoc(accountId, "agchat", albaId, { de: "Alba", texto: mensaje, en: ahora });

  const [subcuentas, agtareas, historial] = await Promise.all([
    col(accountId, "subcuentas"),
    col(accountId, "agtareas"),
    col(accountId, "agchat"),
  ]);

  const clientesTxt = subcuentas
    .filter((s) => !s.ejemplo)
    .map((s) => `${s.id}: ${s.nombre}`)
    .join(", ") || "(sin clientes todavía)";

  const estadoTxt =
    [...agtareas]
      .sort((a, b) => String(b.creado || "").localeCompare(String(a.creado || "")))
      .slice(0, 6)
      .map((t) => `- ${t.a} (${t.c}): «${t.t}» — ${t.s}${t.out ? ": " + String(t.out).slice(0, 140) : ""}`)
      .join("\n") || "(todavía no han hecho nada)";

  const historialTxt = [...historial]
    .sort((a, b) => String(a.en || "").localeCompare(String(b.en || "")))
    .slice(-10)
    .map((m) => `${m.de}: ${String(m.texto || "").slice(0, 400)}`)
    .join("\n");

  const userPrompt = `Clientes (id: nombre): ${clientesTxt}

Estado actual del trabajo (es lo único que han hecho; no inventes más):
${estadoTxt}

Conversación reciente:
${historialTxt}

Responde al último mensaje de Alba como el equipo, según las reglas que tienes.`;

  // Chat del equipo con Haiku (el modelo más barato): el texto fijo del equipo va cacheado.
  let out: { respuestas?: Array<{ agente: string; texto: string; tarea: { area: string; cliente: string; titulo: string } | null }> };
  try {
    const r = await pedirIA({ accountId, nivel: "rapido", system: equipoSystemPrompt(), user: userPrompt, maxTokens: 900, schema: RESPUESTA_SCHEMA });
    out = (r.json as typeof out) || {};
  } catch (e) {
    if (e instanceof LimiteIA) return NextResponse.json({ error: e.message }, { status: 429 });
    return NextResponse.json({ error: "No se ha podido hablar con Claude: " + (e instanceof Error ? e.message : "error") }, { status: 502 });
  }

  const respuestas = Array.isArray(out.respuestas) ? out.respuestas.slice(0, 3) : [];
  const nuevos: Doc[] = [{ id: albaId, de: "Alba", texto: mensaje, en: ahora }];

  for (const r of respuestas) {
    const area = areaOf(r.agente);
    if (!area) continue;
    let tareaId: string | null = null;
    const tk = r.tarea;
    if (tk && typeof tk === "object" && (AREAS as readonly string[]).includes(tk.area) && subcuentas.some((s) => s.id === tk.cliente)) {
      const titulo = String(tk.titulo || "").trim().slice(0, 200);
      if (titulo) {
        tareaId = uid("at");
        await setDoc(accountId, "agtareas", tareaId, {
          area: tk.area,
          a: ag(tk.area)[0],
          c: tk.cliente,
          t: titulo,
          s: "pendiente",
          creado: ahora,
          out: "",
        });
      }
    }
    const msgId = uid("ac");
    const doc = { de: ag(area)[0], area, texto: String(r.texto || "").slice(0, 1200), en: new Date().toISOString(), tareaId };
    await setDoc(accountId, "agchat", msgId, doc);
    nuevos.push({ id: msgId, ...doc });
  }

  return NextResponse.json({ ok: true, mensajes: nuevos });
}

export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  // Datos de las 9 agentes para que la UI pinte nombre, color y disciplina sin hardcodear.
  return NextResponse.json({
    agentes: AREAS.map((a) => ({ area: a, nombre: ag(a)[0], color: ag(a)[1], colorTexto: ag(a)[2], disciplina: af(a) })),
  });
}
