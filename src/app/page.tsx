import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");
  redirect(roleHome(session.role));
}

function roleHome(role: string) {
  if (role === "PURCHASING") return "/purchasing";
  if (role === "WAREHOUSE") return "/warehouse";
  if (role === "DEPT_APPROVER") return "/department";
  if (role === "ADMIN_PRODUKSI" || role === "ADMIN_INDIRECT") return "/department";
  return "/supplier";
}
