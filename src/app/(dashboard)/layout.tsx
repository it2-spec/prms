import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser, destroySession } from "@/lib/auth";
import DashboardShell from "@/components/DashboardShell";
import BottomNavigation from "@/components/BottomNavigation";

export const dynamic = "force-dynamic";

type NavItem = {
  href: string;
  label: string;
  icon: string;
};

const NAV: Record<string, NavItem[]> = {
  PURCHASING: [
    { href: "/purchasing", label: "Dashboard", icon: "stroke-home" },
    { href: "/purchasing/purchase-requests", label: "Purchase Requests (PR)", icon: "stroke-file" },
    { href: "/purchasing/purchase-orders", label: "Purchase Orders", icon: "stroke-file" },
    { href: "/purchasing/deliveries", label: "Deliveries", icon: "stroke-progress-delivery" },
    { href: "/purchasing/receivings", label: "Receivings", icon: "stroke-package" },
    { href: "/purchasing/stock", label: "Material Stock", icon: "stroke-table" },
    { href: "/purchasing/outgoing", label: "Outgoing Material", icon: "stroke-delivered" },
    { href: "/purchasing/items", label: "Master Items", icon: "stroke-table" },
    { href: "/purchasing/suppliers", label: "Master Suppliers", icon: "stroke-user" },
    { href: "/purchasing/warehouses", label: "Master Warehouses", icon: "stroke-widget" },
    { href: "/purchasing/reports", label: "Reports", icon: "stroke-reports" },
    { href: "/purchasing/audit", label: "Audit Log", icon: "stroke-activity" },
    { href: "/purchasing/users", label: "Account Management", icon: "stroke-user" },
    { href: "/purchasing/devices", label: "Registered Devices", icon: "stroke-device" },
  ],
  ADMIN_PRODUKSI: [
    { href: "/department", label: "Dashboard", icon: "stroke-home" },
    { href: "/purchasing/purchase-requests", label: "Purchase Requests (PR)", icon: "stroke-file" },
    { href: "/purchasing/receivings", label: "Receivings", icon: "stroke-package" },
    { href: "/purchasing/stock", label: "Production Material Stock", icon: "stroke-package" },
  ],
  ADMIN_INDIRECT: [
    { href: "/department", label: "Dashboard", icon: "stroke-home" },
    { href: "/purchasing/purchase-requests", label: "Purchase Requests (PR)", icon: "stroke-file" },
    { href: "/purchasing/receivings", label: "Receivings", icon: "stroke-package" },
  ],
  DEPT_APPROVER: [
    { href: "/department", label: "Dashboard", icon: "stroke-home" },
    { href: "/purchasing/purchase-requests", label: "PR Approvals", icon: "stroke-file" },
  ],
  WAREHOUSE: [
    { href: "/warehouse", label: "Dashboard", icon: "stroke-home" },
    { href: "/warehouse/scan", label: "Scan Incoming", icon: "stroke-search" },
    { href: "/purchasing/receivings", label: "Receivings", icon: "stroke-package" },
    { href: "/warehouse/outgoing", label: "Scan Outgoing", icon: "stroke-progress-delivery" },
    { href: "/warehouse/stock", label: "Material Stock", icon: "stroke-package" },
    { href: "/warehouse/settings", label: "Settings", icon: "stroke-widget" },
  ],
  SUPPLIER: [
    { href: "/supplier", label: "Dashboard", icon: "stroke-home" },
    { href: "/supplier/purchase-orders", label: "Purchase Orders", icon: "stroke-file" },
    { href: "/supplier/deliveries", label: "Deliveries", icon: "stroke-progress-delivery" },
  ],
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, dbUser } = await getSessionUser();
  if (!user) redirect("/login?msg=session_expired");

  const role = user.role as keyof typeof NAV;
  let items = NAV[role] ?? [];
  const isPurchasingApprover =
    role === "PURCHASING" && (user.approvalLevel === 1 || user.approvalLevel === 2);

  // Presdir L2 dan Manager L1 hanya melihat menu Purchase Orders
  if (isPurchasingApprover) {
    items = [
      { href: "/purchasing/purchase-orders", label: "Purchase Orders", icon: "stroke-file" },
    ];
  }

  const roleLabel =
    role === "WAREHOUSE"
      ? "Warehouse"
      : role === "SUPPLIER"
      ? "Supplier"
      : role === "ADMIN_PRODUKSI"
      ? "Production Admin"
      : role === "ADMIN_INDIRECT"
      ? "Indirect Admin"
      : role === "DEPT_APPROVER"
      ? "Dept Approver (SPV/Manager)"
      : user.approvalLevel === 2
      ? "President Director"
      : user.approvalLevel === 1
      ? "Purchasing Manager"
      : "Purchasing";


  async function logout() {
    "use server";
    await destroySession();
    redirect("/login?msg=logout");
  }

  return (
    <DashboardShell
      user={{ name: user.name ?? "", username: user.username, role: user.role, approvalLevel: user.approvalLevel }}
      roleLabel={roleLabel}
      items={items}
      logoutAction={logout}
    >
      {children}
      {role === "WAREHOUSE" && (
        <Suspense fallback={null}>
          <BottomNavigation items={items} />
        </Suspense>
      )}
      {role === "DEPT_APPROVER" && (
        <Suspense fallback={null}>
          <BottomNavigation
            className="md:hidden"
            hideOnDetailPr={true}
            items={[
              { href: "/department", label: "Home", icon: "stroke-home" },
              { href: "/purchasing/purchase-requests", label: "Approval", icon: "stroke-approval" },
              {
                href: "/purchasing/purchase-requests?tab=history",
                label: "History",
                icon: "stroke-delivered",
              },
              { href: "#profile", label: "Profile", icon: "stroke-user" },
            ]}
            profileSheet={{
              name: dbUser?.name ?? user.name ?? "",
              username: user.username,
              roleLabel,
              departments:
                dbUser?.departments && dbUser.departments.length > 0
                  ? dbUser.departments
                  : user.departments ?? [],
              logoutAction: logout,
            }}
          />
        </Suspense>
      )}
    </DashboardShell>
  );
}
