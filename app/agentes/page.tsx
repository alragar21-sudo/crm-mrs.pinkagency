import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";
import { OFICINA_URL } from "@/lib/oficina";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentes · Mrs. Pink" };

// El panel de agentes que llamaba a Claude vive ahora en la Oficina
// (artefacto de claude.ai): toda la IA corre con la suscripción de Alba.
export default async function AgentesPage() {
  const user = await getTeamUser();
  if (!user) redirect("/");
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        textAlign: "center",
        padding: 24,
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        background: "#F6F5EC",
        color: "#30150E",
      }}
    >
      <h1 style={{ fontSize: 22, margin: 0 }}>Los agentes ahora viven en la Oficina</h1>
      <p style={{ maxWidth: 440, margin: 0, color: "#5c4a44" }}>
        Las tareas, el chat y las 9 agentes de Mrs. Pink se llevan desde la Oficina, el artefacto de claude.ai. Este
        panel del CRM ya no hace falta.
      </p>
      <a
        href={OFICINA_URL}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          background: "#530F0E",
          color: "#F6F5EC",
          borderRadius: 999,
          padding: "10px 20px",
          textDecoration: "none",
          fontWeight: 600,
          fontSize: 14,
        }}
      >
        Ir a la Oficina
      </a>
      <a href="/crm" style={{ color: "#530F0E", fontSize: 13, textDecoration: "underline" }}>
        Ir al CRM
      </a>
    </main>
  );
}
