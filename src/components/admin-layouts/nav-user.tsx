"use client"

import * as React from "react"

import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"

import {
  ChevronsUpDownIcon,
  LogOutIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { SecurityMfaDialog } from "@/components/SecurityMfaDialog"
import { ThemeToggle } from "@/components/ui/theme-toggle"

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "U"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function NavUser({
  user,
  logoutAction,
}: {
  user: {
    name: string
    username: string
    roleLabel: string
  }
  logoutAction: () => Promise<void>
}) {
  const { isMobile } = useSidebar()
  const [isPending, startTransition] = React.useTransition()
  const [securityOpen, setSecurityOpen] = React.useState(false)

  const displayName = user.name || user.username || "User"
  const subtitle = `@${user.username} · ${user.roleLabel}`
  const initials = getInitials(displayName)

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction()
    })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="
                  border border-border
                  bg-background
                  hover:bg-muted

                  group-data-[collapsible=icon]:border-0
                  group-data-[collapsible=icon]:bg-transparent
                  group-data-[collapsible=icon]:!p-0
                "
              />
            }
          >
            <Avatar>
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>

            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">
                {displayName}
              </span>

              <span className="truncate text-xs text-muted-foreground">
                {subtitle}
              </span>
            </div>

            <ChevronsUpDownIcon className="ml-auto size-4 text-muted-foreground" />
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-60 p-2"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            {/* User Info */}
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar>
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>

                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">
                      {displayName}
                    </span>

                    <span className="truncate text-xs text-muted-foreground">
                      {subtitle}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            {/* Theme */}
            <DropdownMenuGroup>
              <ThemeToggle />
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            {/* Security & 2FA */}
            <DropdownMenuItem onClick={() => setSecurityOpen(true)}>
              <ShieldCheckIcon />
              Security &amp; 2FA
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {/* Logout */}
            <DropdownMenuItem
              variant="destructive"
              disabled={isPending}
              onClick={handleLogout}
            >
              <LogOutIcon />
              {isPending ? "Logging out..." : "Log out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
      <SecurityMfaDialog open={securityOpen} onOpenChange={setSecurityOpen} />
    </SidebarMenu>
  )
}
