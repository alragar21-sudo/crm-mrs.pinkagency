import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getSessionUser, isClienteUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// La Oficina de Mrs. Pink, dentro del propio software (antes era un artefacto de claude.ai).
export async function GET(req: Request) {
  const user = await getSessionUser();
  const base = new URL(req.url);
  if (!user) return NextResponse.redirect(new URL("/login?next=/oficina", base));
  if (isClienteUser(user)) return NextResponse.redirect(new URL("/plataforma", base));
  const html = await readFile(path.join(process.cwd(), "oficina-app", "index.html"), "utf8");
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
