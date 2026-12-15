"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { SidebarTrigger } from "@/components/ui/sidebar"
import { Badge } from "@/components/ui/badge"
import { HeaderSearch, type HeaderSearchItem } from "@/components/admin-layouts/header-search"
import NotificationBell from "@/components/NotificationBell"

interface AppHeaderProps {
  roleLabel: string
  isApprover: boolean
  isDeptApprover?: boolean
  searchItems: HeaderSearchItem[]
}

export function AppHeader({
  roleLabel,
  isApprover,
  isDeptApprover = false,
  searchItems,
}: AppHeaderProps) {
  const pathname = usePathname()

  const isPrMobileHeaderRoute =
    pathname === "/purchasing/purchase-requests" ||
    (pathname.startsWith("/purchasing/purchase-requests/") &&
      !pathname.endsWith("/new") &&
      !pathname.endsWith("/edit"))

  const isScanResultMobileRoute = pathname === "/warehouse/scan/result"

  const pageTitle = React.useMemo(() => {
    const exactMatch = searchItems.find((item) => item.href === pathname)
    if (exactMatch) return exactMatch.label

    const prefixMatches = searchItems
      .filter((item) => pathname.startsWith(`${item.href}/`))
      .sort((a, b) => b.href.length - a.href.length)

    return prefixMatches[0]?.label ?? "Dashboard"
  }, [pathname, searchItems])

  return (
    <header
      className={`print:hidden h-14 shrink-0 items-center border-b ${
        (isDeptApprover && isPrMobileHeaderRoute) || isScanResultMobileRoute
          ? "hidden md:flex"
          : "flex"
      }`}
    >
      <div className="flex w-full items-center gap-3 px-4">
        {/* Sidebar */}
        <SidebarTrigger className="size-8 shrink-0" />

        {/* Divider */}
        <div className="h-5 w-px bg-border" />

        {/* Page title */}
        <div className="flex min-w-0 items-center">
          <h1
            className={`truncate text-sm ${
              isDeptApprover && pathname === "/department"
                ? "font-extrabold tracking-tight [font-family:var(--font-manrope)]"
                : "font-medium"
            }`}
          >
            {isDeptApprover && pathname === "/department" ? "VELTO" : pageTitle}
          </h1>
        </div>

        {/* Right actions */}
        <div className="ml-auto flex items-center gap-2">
          <div className={isDeptApprover ? "hidden md:block" : undefined}>
            <HeaderSearch items={searchItems} />
          </div>

          <Badge
            variant="secondary"
            className={`${
              isDeptApprover ? "hidden md:inline-flex" : "hidden sm:inline-flex"
            } gap-1.5 font-normal`}
          >
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {roleLabel}
          </Badge>

          <NotificationBell isApprover={isApprover} />
        </div>
      </div>
    </header>
  )
}
