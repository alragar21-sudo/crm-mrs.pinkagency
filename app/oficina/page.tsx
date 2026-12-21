import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";
import { OFICINA_URL } from "@/lib/oficina";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tu Oficina · Mrs. Pink" };

// Página puente: claude.ai no deja que se le meta en un iframe de otro dominio
// (lo dice en su propia Content-Security-Policy), así que no se puede enseñar
// aquí dentro. Esto evita al menos que parezca que la web se ha roto al entrar.
export default async function OficinaPage() {
  const user = await getTeamUser();
  if (!user) redirect("/login?next=/oficina");
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        textAlign: "center",
        padding: 24,
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        background: "#F6F5EC",
        color: "#30150E",
      }}
    >
      <div style={{ color: "#EEABC5", fontWeight: 700, letterSpacing: "-.035em", fontSize: 22 }}>mrs. pink agency</div>
      <h1 style={{ fontSize: 24, margin: 0 }}>Tu Oficina</h1>
      <p style={{ maxWidth: 440, margin: 0, color: "#5c4a44", lineHeight: 1.5 }}>
        La Oficina y las 9 agentes viven en claude.ai, no aquí: es donde corre la IA, con tu suscripción de Claude.
        claude.ai no deja que se le muestre dentro de otra web, así que se abre aparte.
      </p>
      <a
        href={OFICINA_URL}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          background: "#530F0E",
          color: "#F6F5EC",
          borderRadius: 999,
          padding: "12px 24px",
          textDecoration: "none",
          fontWeight: 600,
          fontSize: 15,
          marginTop: 8,
        }}
      >
        Abrir la Oficina ↗
      </a>
      <a href="/crm" style={{ color: "#530F0E", fontSize: 13, textDecoration: "underline", marginTop: 4 }}>
        Ir al CRM
      </a>
    </main>
  );
}
