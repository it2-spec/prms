"use client"

import * as React from "react"
import Link from "next/link"

import { NavMain, type NavGroup } from "@/components/admin-layouts/nav-main"
import { NavUser } from "@/components/admin-layouts/nav-user"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

import { ScrollArea } from "@/components/ui/scroll-area"

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: {
    name: string
    username: string
    role: string
    approvalLevel?: number
  }
  roleLabel: string
  groups: readonly NavGroup[]
  homeHref: string
  logoutAction: () => Promise<void>
}

export function AppSidebar({
  user,
  roleLabel,
  groups,
  homeHref,
  logoutAction,
  className,
  ...props
}: AppSidebarProps) {
  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      className={className ? `print:hidden ${className}` : "print:hidden"}
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="VELTO — Procurement & Receiving Management System"
              render={<Link href={homeHref} />}
            >
              <div className="flex aspect-square size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/velto-sidebar-logo-light.png"
                  alt="VELTO"
                  width={32}
                  height={32}
                  className="block size-8 object-contain dark:hidden"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/velto-sidebar-logo-dark.png"
                  alt="VELTO"
                  width={32}
                  height={32}
                  className="hidden size-8 object-contain dark:block"
                />
              </div>

              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-extrabold tracking-tight [font-family:var(--font-manrope)]">
                  VELTO
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {roleLabel}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <ScrollArea className="h-full">
          <NavMain groups={groups} />
        </ScrollArea>
      </SidebarContent>

      <SidebarFooter>
        <NavUser
          user={{
            name: user.name,
            username: user.username,
            roleLabel,
          }}
          logoutAction={logoutAction}
        />
      </SidebarFooter>

      <SidebarRail className="hover:bg-transparent hover:after:bg-transparent" />
    </Sidebar>
  )
}
