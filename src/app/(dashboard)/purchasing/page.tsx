import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getPurchasingAnalytics } from "@/lib/purchasing-analytics";
import { PurchasingBiDashboard } from "@/components/purchasing/bi/PurchasingBiDashboard";

export const dynamic = "force-dynamic";

export default async function PurchasingDashboard() {
  const { user } = await getSessionUser();
  if (!user || user.role !== "PURCHASING") redirect("/login");

  // Manager L1 dan Presdir L2 langsung diarahkan ke halaman Purchase Orders
  if (user.approvalLevel === 1 || user.approvalLevel === 2) {
    redirect("/purchasing/purchase-orders");
  }

  const initialData = await getPurchasingAnalytics({ preset: "6m" });

  return <PurchasingBiDashboard initialData={initialData} />;
}
