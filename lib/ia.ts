import Anthropic from "@anthropic-ai/sdk";
import { sql } from "./db";

/* Puerta única a la API de Claude, pensada para gastar lo mínimo:
   - Haiku para lo rápido (chat, clasificar, resumir); Sonnet solo para el trabajo de fondo.
   - El texto fijo (personalidades, cerebros, reglas) va en «system» con caché de prompt:
     las siguientes llamadas lo leen a un 10 % del precio.
   - Respuestas cortas (max_tokens bajo) y sin «thinking».
   - Límite de gasto diario y mensual: si se pasa, no llama y avisa.
   - Cada llamada se apunta en crm_records (colección «iauso») con su coste.
   Lo pesado (repaso de la mañana, auditorías de leads, informes) NO pasa por aquí:
   lo hacen las tareas programadas de Claude con la suscripción, por el MCP. */

export type Nivel = "rapido" | "normal";

const MODELO: Record<Nivel, string> = {
  rapido: process.env.IA_MODELO_RAPIDO || "claude-haiku-5-5",
  normal: process.env.IA_MODELO_NORMAL || "claude-sonnet-5-5",
};
// USD por millón de tokens (platform.claude.com/docs/en/about-claude/pricing, diciembre de 2026).
const PRECIO: Record<string, { in: number; out: number; cacheLee: number; cacheEscribe: number }> = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheLee: 0.01, cacheEscribe: 0.125 },
  "claude-sonnet-5-5": { in: 2, out: 10, cacheLee: 0.1, cacheEscribe: 2.5 },
};
const MAX_TOKENS: Record<Nivel, number> = { rapido: 700, normal: 1500 };
const LIMITE_MES = () => Number(process.env.IA_LIMITE_MES_USD || 40);
const LIMITE_DIA = () => Number(process.env.IA_LIMITE_DIA_USD || 4);

export class LimiteIA extends Error {
  constructor(msg: string) { super(msg); this.name = "LimiteIA"; }
}

type Uso = { usd: number; llamadas: number; dias: Record<string, number>; porModelo: Record<string, number> };
const mesDe = (d = new Date()) => d.toISOString().slice(0, 7);
const diaDe = (d = new Date()) => d.toISOString().slice(0, 10);

export async function gastoIA(accountId: string, mes = mesDe()): Promise<Uso & { limiteMes: number; limiteDia: number; hoy: number }> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${accountId} AND collection = 'iauso' AND id = ${mes}
  `) as Array<{ data: Uso }>;
  const u: Uso = rows[0]?.data || { usd: 0, llamadas: 0, dias: {}, porModelo: {} };
  return { ...u, limiteMes: LIMITE_MES(), limiteDia: LIMITE_DIA(), hoy: u.dias?.[diaDe()] || 0 };
}

async function apuntar(accountId: string, modelo: string, usd: number) {
  const mes = mesDe(), dia = diaDe();
  const u = await gastoIA(accountId, mes);
  const nuevo: Uso = {
    usd: +(u.usd + usd).toFixed(6),
    llamadas: u.llamadas + 1,
    dias: { ...u.dias, [dia]: +((u.dias?.[dia] || 0) + usd).toFixed(6) },
    porModelo: { ...u.porModelo, [modelo]: +((u.porModelo?.[modelo] || 0) + usd).toFixed(6) },
  };
  await sql`
    INSERT INTO crm_records (account_id, collection, id, data, updated_at)
    VALUES (${accountId}, 'iauso', ${mes}, ${JSON.stringify({ ...nuevo, id: mes })}::jsonb, now())
    ON CONFLICT (account_id, collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
  `;
}

function coste(modelo: string, u: Anthropic.Usage): number {
  const p = PRECIO[modelo] || PRECIO["claude-sonnet-5-5"];
  const lee = u.cache_read_input_tokens || 0, escribe = u.cache_creation_input_tokens || 0;
  // Cada búsqueda en internet cuesta 0,01 $ aparte de los tokens.
  const busquedas = (u as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests || 0;
  return (u.input_tokens * p.in + lee * p.cacheLee + escribe * p.cacheEscribe + u.output_tokens * p.out) / 1e6 + busquedas * 0.01;
}

let cliente: Anthropic | null = null;

export async function pedirIA(o: {
  accountId: string;
  nivel?: Nivel;
  system: string;          // texto fijo: se cachea
  user: string;            // lo que cambia en cada llamada
  adjuntos?: Anthropic.ContentBlockParam[]; // PDF o imagen de Drive para que lo vea
  maxTokens?: number;
  schema?: Record<string, unknown>; // salida JSON estructurada
  internet?: boolean; // buscar y leer páginas en internet (herramientas de servidor de Anthropic)
  herramientas?: { defs: Anthropic.Tool[]; run: (name: string, input: Record<string, unknown>) => Promise<string> };
}): Promise<{ texto: string; json: unknown; usd: number; modelo: string }> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Falta configurar ANTHROPIC_API_KEY.");
  const nivel = o.nivel || "rapido";
  const modelo = MODELO[nivel];
  const g = await gastoIA(o.accountId);
  if (g.usd >= g.limiteMes) throw new LimiteIA(`Se ha llegado al límite de gasto del mes (${g.limiteMes} $). Súbelo en Vercel (IA_LIMITE_MES_USD) o espera al mes que viene.`);
  if (g.hoy >= g.limiteDia) throw new LimiteIA(`Se ha llegado al límite de gasto de hoy (${g.limiteDia} $). Mañana vuelve a funcionar.`);

  cliente = cliente || new Anthropic();
  const propias = o.herramientas?.defs?.length ? [...o.herramientas.defs] : [];
  if (propias.length) propias[propias.length - 1] = { ...propias[propias.length - 1], cache_control: { type: "ephemeral" } } as Anthropic.Tool;
  const web = o.internet
    ? ([
        { type: "web_search_20260209", name: "web_search", max_uses: nivel === "rapido" ? 3 : 6 },
        { type: "web_fetch_20260209", name: "web_fetch", max_uses: nivel === "rapido" ? 3 : 6, max_content_tokens: 12000 },
      ] as unknown as Anthropic.Tool[])
    : [];
  const tools = propias.length || web.length ? [...propias, ...web] : undefined;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: o.adjuntos?.length ? [...o.adjuntos, { type: "text", text: o.user }] : o.user }];
  let usd = 0, texto = "", previo = "";
  // Con herramientas del cliente: hasta 6 vueltas de consulta antes de responder.
  for (let vuelta = 0; vuelta < 9; vuelta++) {
    const ultima = vuelta === 8;
    const resp = await cliente.messages.create({
      model: modelo,
      max_tokens: Math.min(o.maxTokens || MAX_TOKENS[nivel], 16000),
      // Sin pensar antes de responder: Haiku usa «disabled»; Sonnet 5.5 pide «between_tools».
      thinking: modelo.includes("haiku") ? { type: "disabled" } : { type: "between_tools" },
      system: [{ type: "text", text: o.system, cache_control: { type: "ephemeral" } }],
      ...(tools ? { tools, tool_choice: ultima ? { type: "none" } : { type: "auto" } } : {}),
      ...(o.schema ? { output_config: { format: { type: "json_schema", schema: o.schema } } } : {}),
      messages,
    } as Anthropic.MessageCreateParamsNonStreaming);
    usd += coste(modelo, resp.usage);
    texto = previo + resp.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    // Búsquedas largas en internet: la API pausa el turno y hay que dejarla seguir.
    if (resp.stop_reason === "pause_turn") { previo = texto; messages.push({ role: "assistant", content: resp.content }); continue; }
    previo = "";
    const usos = resp.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (!tools || !usos.length || resp.stop_reason !== "tool_use") break;
    messages.push({ role: "assistant", content: resp.content });
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const u of usos) {
      let out = "";
      try { out = await o.herramientas!.run(u.name, (u.input || {}) as Record<string, unknown>); }
      catch (e) { out = "ERROR: " + ((e as Error).message || "falló"); }
      resultados.push({ type: "tool_result", tool_use_id: u.id, content: out.slice(0, 20_000) });
    }
    messages.push({ role: "user", content: resultados });
  }
  await apuntar(o.accountId, modelo, usd).catch(() => {});
  let json: unknown = null;
  if (o.schema) { try { json = JSON.parse(texto); } catch { json = null; } }
  return { texto, json, usd, modelo };
}
