import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { fetchSeoData } from "@/lib/google-seo";

export const dynamic = "force-dynamic";

/* SEO de mrspinkagency.com: Search Console (búsquedas) + GA4 (tráfico real).
   Requiere GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET,
   GOOGLE_OAUTH_REFRESH_TOKEN, GSC_SITE_URL y GA4_PROPERTY_ID en Vercel. */

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado." }, { status: 401 });

  const configured = Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN &&
      process.env.GSC_SITE_URL &&
      process.env.GA4_PROPERTY_ID,
  );
  if (!configured) {
    return NextResponse.json({ error: "Faltan credenciales de Google en el servidor." }, { status: 501 });
  }

  try {
    const data = await fetchSeoData();
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "No se pudo conectar con Google." },
      { status: 502 },
    );
  }
}
