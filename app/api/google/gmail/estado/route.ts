import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { accessToken, estadoGmail } from "@/lib/gmail";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getTeamUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  const e = await estadoGmail(user.account_id);
  let permisos: string[] = [];
  if (e.conectado) {
    try {
      const { token } = await accessToken(user.account_id);
      const j = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`).then((r) => r.json());
      permisos = String(j.scope || "").split(" ").map((x) => x.replace("https://www.googleapis.com/auth/", "")).filter(Boolean);
    } catch { /* sin datos */ }
  }
  return NextResponse.json({ ...e, permisos });
}
