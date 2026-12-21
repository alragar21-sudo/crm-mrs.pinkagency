import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Las agentes viven en la Oficina, dentro del propio software.
export default function AgentesPage() {
  redirect("/oficina#equipo");
}
