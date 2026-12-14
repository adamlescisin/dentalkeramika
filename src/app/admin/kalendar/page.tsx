import { redirect } from "next/navigation";
import { getAdminSession } from "../../../lib/admin-auth";
import KalendarClient from "./KalendarClient";

export const dynamic = "force-dynamic";

// Full admins only — restricted admins are sent back to the overview.
export default async function Page() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/prihlasit");
  if (session.adminRole !== "full") redirect("/admin");
  return <KalendarClient />;
}
