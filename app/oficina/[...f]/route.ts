import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TIPOS: Record<string, string> = { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp" };
const AGENTES = ["olivia", "vera", "nora", "martina", "lucia", "frida", "lola", "clara", "ada", "greta", "iris"];
const PERMITIDOS = new Set(["app.js", "app.css", "claude-shim.js", "lib/html2canvas.min.js", "lib/jspdf.umd.min.js",
  ...AGENTES.map((n) => `lib/agentes/${n}.webp`),
  ...["fondo", "robot", "vacia-mesa", ...AGENTES.flatMap((n) => ["mesa", "pie", "puf"].flatMap((p) => [`${n}-${p}`, `${n}-${p}-viva`]))].map((n) => `lib/oficina3d/${n}.webp`)]);

// Archivos de la Oficina, solo para el equipo (llevan datos de la agencia).
export async function GET(_req: Request, ctx: { params: Promise<{ f: string[] }> }) {
  const user = await getTeamUser();
  if (!user) return new NextResponse("No autorizado", { status: 401 });
  const rel = (await ctx.params).f.join("/");
  if (!PERMITIDOS.has(rel)) return new NextResponse("No encontrado", { status: 404 });
  const buf = await readFile(path.join(process.cwd(), "oficina-app", rel));
  return new NextResponse(buf, { headers: { "Content-Type": TIPOS[path.extname(rel)] || "application/octet-stream", "Cache-Control": rel.startsWith("lib/oficina3d/") ? "private, max-age=86400" : "private, max-age=300" } });
}
