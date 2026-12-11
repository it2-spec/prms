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

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-2xl border border-slate-200 shadow-xl">
        <div className="flex flex-col items-center">
          <img
            className="h-12 sm:h-14 w-auto object-contain"
            src="/simpul-sidebar.svg"
            alt="SIMPUL"
            width={362}
            height={82}
          />
          <h2 className="mt-6 text-center text-3xl font-extrabold text-slate-900">
          </h2>
          <p className="mt-2 text-center text-sm text-slate-500">
            Sistem Integrasi Purchasing & Logistik
          </p>
        </div>
        <LoginForm msg={params.msg} />
      </div>
    </div>
  );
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
