import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getTeamUser } from "@/lib/auth";
import { GMAIL_SCOPE, clienteGmail, redirectUri } from "@/lib/gmail";

export const dynamic = "force-dynamic";

// Paso 1: manda a Google para dar permiso de envío con el Gmail de la agencia.
export async function GET(req: Request) {
  const user = await getTeamUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/api/google/gmail/connect", req.url));
  const cli = await clienteGmail(user.account_id);
  if (!cli) return NextResponse.redirect(new URL("/oficina#ajustes", req.url));
  const state = randomBytes(16).toString("hex");
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: cli.id,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  const res = NextResponse.redirect(u.toString());
  res.cookies.set("gmail_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/google/gmail", maxAge: 600 });
  return res;
}
