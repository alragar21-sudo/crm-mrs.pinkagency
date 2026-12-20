import { sql } from "./db";

/* KPIs de un cliente a partir de sus datos del CRM (contactos, oportunidades, citas,
   facturas, campanasAds). Lo usa tanto la herramienta MCP get_client_metrics como el
   portal del cliente (evolución), para que ambos muestren siempre el mismo número. */

type Doc = Record<string, unknown>;

async function all(acc: string, col: string): Promise<Doc[]> {
  const rows = (await sql`
    SELECT data FROM crm_records WHERE account_id = ${acc} AND collection = ${col}
  `) as Array<{ data: Doc }>;
  return rows.map((r) => r.data);
}

const day = (s: unknown) => String(s || "").slice(0, 10);
const inRange = (s: unknown, desde?: string, hasta?: string) => {
  const d = day(s);
  if (!d) return false;
  if (desde && d < desde) return false;
  if (hasta && d > hasta) return false;
  return true;
};
const norm = (s: unknown) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const GANADO = /ganad|cliente|cerrad|firmad/i;
const PROPUESTA = /propuesta|presupuesto|negociaci/i;
const CUALIF = /cualificad|contactad|cita|visita|propuesta|negociaci|ganad|cliente/i;

/** Busca la subcuenta del CRM de un cliente por id exacto o, si no, por nombre parecido. */
export async function findSub(acc: string, cliente?: string, clienteId?: string): Promise<Doc | null> {
  const subs = await all(acc, "subcuentas");
  const id = String(clienteId || "");
  return (
    subs.find((s) => s.id === id || s.id === "s-" + id || s.oficina === id) ||
    subs.find((s) => cliente && norm(s.nombre) === norm(cliente)) ||
    subs.find((s) => cliente && norm(s.nombre).includes(norm(cliente).split(" ")[0])) ||
    null
  );
}

export type ClientMetrics = {
  subcuenta: string;
  periodo: { desde: string | null; hasta: string | null };
  leads: number;
  leads_cualificados: number;
  citas: number;
  propuestas: number;
  clientes: number;
  ingresos: number;
  inversion: number | null;
};

/** KPIs de una subcuenta ya identificada (ver findSub). */
export async function metricasSubcuenta(acc: string, sub: Doc, desde?: string, hasta?: string): Promise<ClientMetrics> {
  const S = String(sub.id);
  const [cs, ops, cis, fas, ads] = await Promise.all([
    all(acc, "contactos"),
    all(acc, "oportunidades"),
    all(acc, "citas"),
    all(acc, "facturas"),
    all(acc, "campanasAds"),
  ]);
  const leads = cs.filter((c) => c.sub === S && inRange(c.creado, desde, hasta));
  const opsS = ops.filter((o) => o.sub === S);
  const opsP = opsS.filter((o) => inRange(o.actualizado || o.creado, desde, hasta));
  const leadIds = new Set(leads.map((c) => c.id));
  const cualif = new Set(opsS.filter((o) => leadIds.has(o.contactoId) && CUALIF.test(String(o.etapa || ""))).map((o) => o.contactoId));
  leads
    .filter((c) => Array.isArray(c.etiquetas) && (c.etiquetas as string[]).some((e) => /cualificad/i.test(e)))
    .forEach((c) => cualif.add(c.id));
  const citas = cis.filter((c) => c.sub === S && inRange(c.inicio, desde, hasta) && c.estado !== "cancelada").length;
  const ingresos = fas
    .filter((f) => f.sub === S && f.estado === "pagada" && inRange(f.pagada || f.emitida, desde, hasta))
    .reduce((s, f) => s + (Number(f.importe) || 0), 0);
  const inv = ads.filter((c) => c.sub === S).reduce((s, c) => s + (Number((c as Doc).gastado) || 0), 0);
  return {
    subcuenta: String(sub.nombre || ""),
    periodo: { desde: desde || null, hasta: hasta || null },
    leads: leads.length,
    leads_cualificados: cualif.size,
    citas,
    propuestas: opsP.filter((o) => PROPUESTA.test(String(o.etapa || ""))).length,
    clientes: opsP.filter((o) => GANADO.test(String(o.etapa || ""))).length,
    ingresos,
    inversion: inv || null,
  };
}
