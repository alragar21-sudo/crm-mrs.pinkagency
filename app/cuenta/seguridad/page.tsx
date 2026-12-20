import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";
import SeguridadForm from "./SeguridadForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seguridad · Mrs. Pink" };

export default async function SeguridadPage() {
  const user = await getTeamUser();
  if (!user) redirect("/login?next=/cuenta/seguridad");
  return <SeguridadForm email={user.email} />;
}
