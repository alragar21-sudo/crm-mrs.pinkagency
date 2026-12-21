import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSessionUser, isClienteUser } from "@/lib/auth";
import { OFICINA_URL } from "@/lib/oficina";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (isClienteUser(user)) redirect("/plataforma");

  // Para el equipo, portal.mrspinkagency.com es un atajo a la Oficina, no al CRM.
  // Los clientes (arriba) siguen yendo a su portal igual en ese mismo dominio.
  const host = (await headers()).get("host") || "";
  if (/^portal\./.test(host)) redirect(OFICINA_URL);
  redirect("/crm");
}
