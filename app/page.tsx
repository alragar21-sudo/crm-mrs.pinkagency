import { redirect } from "next/navigation";
import { getSessionUser, isClienteUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (isClienteUser(user)) redirect("/plataforma");
  redirect("/crm");
}
