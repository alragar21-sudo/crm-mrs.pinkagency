import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { setDoc } from "@/lib/records";
import { esArea, nombreAgente, promptSistema } from "@/lib/agentes";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Salida = {
  contexto?: string;
  hecho?: string;
  queda?: string;
  siguiente?: string;
  entregable?: string;
  pide?: Array<{ area?: unknown; tarea?: unknown; motivo?: unknown }>;
};

type Tarea = {
  id: string;
  c: string;
  t: string;
  a: string;
  s: string;
  p: number;
  k?: string;
  d: string;
  sum?: unknown;
  out?: string;
  reg?: Array<[string, string]>;
  [k: string]: unknown;
};

async function getDoc(accountId: string, col: string, id: string) {
  const rows = (await sql`
    SELECT data FROM crm_records
    WHERE account_id = ${accountId} AND collection = ${col} AND id = ${id}
    LIMIT 1
  `) as Array<{ data: Record<string, unknown> }>;
  return rows[0]?.data ?? null;
}

// Memoria del cliente que la agente lee antes de trabajar (sin credenciales ni datos de pago).
function memoriaParaPrompt(c: Record<string, unknown>): string {
  const pick = {
    nombre: c.name,
    sector: c.sector,
    ficha: c.ficha,
    servicios: c.serv,
    cerebro: c.brain,
    memoria: c.mem,
    objetivos: c.obj,
  };
  return JSON.stringify(pick, null, 1);
}

// Ejecuta una tarea con la agente de su área: lee la memoria del cliente, busca en la web lo que
// necesite verificar, hace el trabajo con el proceso de su disciplina y lo deja como borrador.
// Si necesita algo de otra disciplina, crea la tarea en el tablero de esa área ("pide"). Nunca publica, envía ni gasta nada: eso lo aprueba una persona.
export async function POST(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Falta conectar Claude (ANTHROPIC_API_KEY en Vercel)" }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id || id.length > 100) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });

  const tarea = (await getDoc(user.account_id, "agtareas", id)) as Tarea | null;
  if (!tarea) return NextResponse.json({ error: "No encuentro la tarea." }, { status: 404 });
  const cliente = await getDoc(user.account_id, "memorias", String(tarea.c));
  if (!cliente) return NextResponse.json({ error: "No encuentro la memoria del cliente." }, { status: 404 });

  const area = String(tarea.a);
  const agente = nombreAgente(area);
  const nivel = typeof tarea.nivel === "number" ? tarea.nivel : 0;
  const puedePedir = nivel < 1; // una tarea pedida por otra agente no genera más peticiones (evita cadenas)
  const historial = (tarea.reg ?? [])
    .map((r) => (Array.isArray(r) ? r[0] : ""))
    .filter(Boolean)
    .slice(-8)
    .join("\n");

  const system = promptSistema(area, String(cliente.name), puedePedir);

  const prompt = `<memoria_del_cliente>
${memoriaParaPrompt(cliente)}
</memoria_del_cliente>

<historial_de_la_tarea>
${historial || "(sin historial)"}
</historial_de_la_tarea>

Fecha de hoy: ${new Date().toISOString().slice(0, 10)}
Tarea: ${tarea.t}
Área: ${area}`;

  const client = new Anthropic();
  let out: Salida;
  const fuentes = new Map<string, string>();
  try {
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
    let text = "";
    // Con búsqueda web la respuesta puede pausarse (pause_turn): se continúa hasta 3 veces.
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      const response = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
            max_uses: 5,
            user_location: { type: "approximate", country: "ES", timezone: "Europe/Madrid" },
          },
        ],
        messages,
      });
      if (response.stop_reason === "refusal") {
        return NextResponse.json({ error: "Claude no ha querido hacer esta tarea." }, { status: 422 });
      }
      for (const b of response.content) {
        if (b.type === "text") {
          text += b.text;
          for (const c of b.citations ?? []) {
            if (c.type === "web_search_result_location" && c.url) fuentes.set(c.url, c.title ?? c.url);
          }
        }
      }
      if (response.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: response.content });
    }
    text = text.trim();
    out = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Claude está saturado, prueba en un minuto." }, { status: 429 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "La respuesta de Claude no se ha podido leer." }, { status: 502 });
    }
    console.error("agentes/run", error);
    return NextResponse.json({ error: "Error al hablar con Claude." }, { status: 502 });
  }

  const ahora = new Date().toISOString().slice(0, 16).replace("T", " ");

  // "Pide": crea una tarea nueva en el tablero de la otra área, pendiente de que Alba la revise.
  const nuevas: Tarea[] = [];
  if (puedePedir && Array.isArray(out.pide)) {
    for (const p of out.pide.slice(0, 3)) {
      const destino = String(p?.area ?? "").trim();
      const que = String(p?.tarea ?? "").trim().slice(0, 300);
      if (!esArea(destino) || destino === area || !que) continue;
      const motivo = String(p?.motivo ?? "").trim().slice(0, 400);
      const nid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const nueva: Tarea = {
        id: nid,
        c: tarea.c,
        t: que,
        a: destino,
        s: "pendiente",
        p: 0,
        k: "apr",
        d: new Date(Date.now() + 2 * 864e5).toISOString(),
        nueva: true,
        sum: null,
        out: "",
        creado: new Date().toISOString(),
        pedidaPor: { id, area, agente },
        nivel: nivel + 1,
        reg: [[`Pedida por ${agente} (${area}) para «${String(tarea.t).slice(0, 80)}»${motivo ? ": " + motivo : ""}`, ahora]],
      };
      await setDoc(user.account_id, "agtareas", nid, nueva);
      nuevas.push(nueva);
    }
  }

  let entregable = String(out.entregable ?? "");
  if (fuentes.size) {
    entregable += "\n\nFuentes consultadas:\n" + [...fuentes].map(([u, t]) => `- ${t}: ${u}`).join("\n");
  }

  const auto = tarea.k === "auto";
  const actualizada: Tarea = {
    ...tarea,
    s: auto ? "hecha" : "aprobar",
    p: auto ? 3 : 2,
    nueva: false,
    out: entregable.slice(0, 50000),
    sum: [out.contexto ?? "", out.hecho ?? "", out.queda ?? "", out.siguiente ?? ""].map((x) => String(x).slice(0, 600)),
    reg: [
      ...(tarea.reg ?? []),
      [`${agente} terminó el borrador`, ahora] as [string, string],
      ...nuevas.map((n) => [`${agente} pidió a ${nombreAgente(n.a)} (${n.a}): ${n.t}`, ahora] as [string, string]),
    ],
  };
  await setDoc(user.account_id, "agtareas", id, actualizada);
  return NextResponse.json({ tarea: actualizada, nuevas });
}
