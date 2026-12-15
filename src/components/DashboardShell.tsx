"use client"

import * as React from "react"
import {
  Activity,
  BarChart3,
  ClipboardList,
  Database,
  FileText,
  History,
  Home,
  Laptop,
  Package,
  QrCode,
  Settings,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/admin-layouts/app-sidebar"
import { AppHeader } from "@/components/admin-layouts/app-header"
import type { NavGroup, NavItem as SidebarNavItem } from "@/components/admin-layouts/nav-main"
import type { HeaderSearchItem } from "@/components/admin-layouts/header-search"
import PushNotificationManager from "@/components/PushNotificationManager"

type NavItem = {
  href: string
  label: string
  icon: string
}

interface DashboardShellProps {
  user: { name: string; username: string; role: string; approvalLevel?: number }
  roleLabel: string
  items: NavItem[]
  children: React.ReactNode
  logoutAction: () => Promise<void>
}

const iconMap: Record<string, LucideIcon> = {
  "stroke-home": Home,
  "stroke-file": FileText,
  "stroke-progress-delivery": Truck,
  "stroke-package": Package,
  "stroke-table": Database,
  "stroke-user": Users,
  "stroke-reports": BarChart3,
  "stroke-activity": Activity,
  "stroke-search": QrCode,
  "stroke-form": ClipboardList,
  "stroke-delivered": History,
  "stroke-device": Laptop,
  "stroke-widget": Settings,
}

const HOME_HREFS = new Set([
  "/purchasing",
  "/warehouse",
  "/supplier",
  "/department",
])

const MASTER_HREFS = new Set([
  "/purchasing/items",
  "/purchasing/suppliers",
  "/purchasing/warehouses",
])

const SYSTEM_HREFS = new Set([
  "/purchasing/reports",
  "/purchasing/audit",
  "/purchasing/users",
  "/purchasing/devices",
  "/warehouse/settings",
])

function buildNavGroups(items: NavItem[]): {
  groups: NavGroup[]
  searchItems: HeaderSearchItem[]
} {
  const toSidebarItem = (item: NavItem): SidebarNavItem => ({
    title: item.label,
    url: item.href,
    icon: iconMap[item.icon] ?? Home,
    exact: HOME_HREFS.has(item.href),
  })

  if (items.length < 5) {
    const mapped = items.map(toSidebarItem)
    return {
      groups: [{ label: "Navigation", items: mapped }],
      searchItems: items.map((item) => ({
        label: item.label,
        href: item.href,
        group: "Navigation",
        icon: iconMap[item.icon] ?? Home,
      })),
    }
  }

  const menuUtama: NavItem[] = []
  const operasional: NavItem[] = []
  const masterData: NavItem[] = []
  const sistem: NavItem[] = []

  for (const item of items) {
    if (HOME_HREFS.has(item.href)) {
      menuUtama.push(item)
    } else if (MASTER_HREFS.has(item.href)) {
      masterData.push(item)
    } else if (SYSTEM_HREFS.has(item.href)) {
      sistem.push(item)
    } else {
      operasional.push(item)
    }
  }

  const buckets: { label: string; raw: NavItem[] }[] = [
    { label: "Main Menu", raw: menuUtama },
    { label: "Operations", raw: operasional },
    { label: "Master Data", raw: masterData },
    { label: "System", raw: sistem },
  ].filter((bucket) => bucket.raw.length > 0)

  const groups: NavGroup[] = buckets.map((bucket) => ({
    label: bucket.label,
    items: bucket.raw.map(toSidebarItem),
  }))

  const searchItems: HeaderSearchItem[] = buckets.flatMap((bucket) =>
    bucket.raw.map((item) => ({
      label: item.label,
      href: item.href,
      group: bucket.label,
      icon: iconMap[item.icon] ?? Home,
    }))
  )

  return { groups, searchItems }
}

export default function DashboardShell({
  user,
  roleLabel,
  items,
  children,
  logoutAction,
}: DashboardShellProps) {
  const isWarehouse = user.role === "WAREHOUSE"
  const isDeptApprover = user.role === "DEPT_APPROVER"
  const isApprover =
    user.role === "PURCHASING" &&
    (user.approvalLevel === 1 || user.approvalLevel === 2)

  const { groups, searchItems } = React.useMemo(
    () => buildNavGroups(items),
    [items]
  )

  const homeHref = React.useMemo(() => {
    const homeItem = items.find((item) => HOME_HREFS.has(item.href))
    return homeItem?.href ?? items[0]?.href ?? "/"
  }, [items])

  return (
    <SidebarProvider className="h-svh overflow-hidden print:h-auto print:overflow-visible">
      <AppSidebar
        user={user}
        roleLabel={roleLabel}
        groups={groups}
        homeHref={homeHref}
        logoutAction={logoutAction}
      />

      <SidebarInset className="overflow-hidden print:overflow-visible">
        <AppHeader
          roleLabel={roleLabel}
          isApprover={isApprover}
          isDeptApprover={isDeptApprover}
          searchItems={searchItems}
        />

        <main
          className={
            isWarehouse
              ? "min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 pb-24 print:overflow-visible print:p-0"
              : isDeptApprover
              ? "min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 pb-24 md:pb-6 print:overflow-visible print:p-0"
              : "min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 print:overflow-visible print:p-0"
          }
        >
          {children}
        </main>
      </SidebarInset>

      <PushNotificationManager />
    </SidebarProvider>
  )
}
