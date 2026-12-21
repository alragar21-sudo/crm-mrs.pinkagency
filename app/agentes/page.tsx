import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Ruta antigua: las agentes viven ahora dentro del propio CRM (pestaña "Agentes").
export default async function AgentesPage() {
  const user = await getTeamUser();
  redirect(user ? "/crm" : "/");
}
