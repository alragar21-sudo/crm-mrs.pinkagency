import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Ruta antigua (cuando las agentes vivían en el artefacto de claude.ai).
// Ahora las agentes son nativas del CRM: pestaña "Agentes" dentro de /crm.
export default async function OficinaPage() {
  const user = await getTeamUser();
  redirect(user ? "/crm" : "/");
}
