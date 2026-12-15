import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; msg?: string }>;
}) {
  const params = await searchParams;
  if (!params.msg) {
    const { user } = await getSessionUser();
    if (user) {
      redirect(roleHome(user.role));
    }
  }

  return <LoginForm msg={params.msg} />;
}

function roleHome(role: string) {
  switch (role) {
    case "PURCHASING":
      return "/purchasing";
    case "WAREHOUSE":
      return "/warehouse";
    case "ADMIN_PRODUKSI":
    case "ADMIN_INDIRECT":
    case "DEPT_APPROVER":
      return "/purchasing/purchase-requests";
    case "SUPPLIER":
    default:
      return "/supplier";
  }
}
