import { NextResponse } from "next/server";
import { getTeamUser } from "@/lib/auth";
import { clienteGmail, guardarGmail, redirectUri } from "@/lib/gmail";

export const dynamic = "force-dynamic";

// Paso 2: Google vuelve aquí con el permiso; se guarda el token de refresco y se vuelve a la Oficina.
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const u = new URL(req.url);
  const state = u.searchParams.get("state"), code = u.searchParams.get("code");
  const cookie = req.headers.get("cookie") || "";
  const esperado = /(?:^|;\s*)gmail_oauth_state=([a-f0-9]+)/.exec(cookie)?.[1];
  if (!code || !state || state !== esperado) return new NextResponse("No se ha podido conectar Gmail (permiso cancelado o caducado). Vuelve a intentarlo.", { status: 400 });
  const cli = await clienteGmail(user.account_id);
  if (!cli) return NextResponse.redirect(new URL("/oficina#ajustes", req.url));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: cli.id, client_secret: cli.secret,
      redirect_uri: redirectUri(req), grant_type: "authorization_code",
    }),
  });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) return new NextResponse("Google no ha devuelto el permiso de envío. Vuelve a la Oficina → Ajustes → Gmail e inténtalo otra vez.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  let email = "";
  try {
    const me = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${j.access_token}` } }).then((x) => x.json());
    email = String(me.email || "");
  } catch { /* opcional */ }
  await guardarGmail(user.account_id, { refresh_token: j.refresh_token, email });
  const res = NextResponse.redirect(new URL("/oficina#ajustes", req.url));
  res.cookies.delete({ name: "gmail_oauth_state", path: "/api/google/gmail" });
  return res;
}
