import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";
import AgentesShell from "./AgentesShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel de agentes · Mrs. Pink" };

export default async function AgentesPage() {
  const user = await getTeamUser();
  if (!user) redirect("/");
  return <AgentesShell live />;
}
