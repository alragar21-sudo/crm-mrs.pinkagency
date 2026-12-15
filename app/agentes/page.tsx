import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import AgentesShell from "./AgentesShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel de agentes · Mrs. Pink" };

export default async function AgentesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <AgentesShell live />;
}
