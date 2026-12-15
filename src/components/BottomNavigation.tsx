"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Home,
  QrCode,
  Truck,
  Boxes,
  Settings,
  ClipboardList,
  ClipboardCheck,
  History,
  FileText,
  User,
  Activity,
  Layers,
  PlusCircle,
  Sun,
  Moon,
  Monitor,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ui/theme-provider";
import { SecurityMfaDialog } from "@/components/SecurityMfaDialog";

type NavItem = {
  href: string;
  label: string;
  icon: string;
};

type ProfileSheetInfo = {
  name: string;
  username: string;
  roleLabel: string;
  departments: string[];
  logoutAction: () => Promise<void>;
};

const iconMap: Record<string, React.ComponentType<any>> = {
  "stroke-home": Home,
  "stroke-search": QrCode,
  "stroke-progress-delivery": Truck,
  "stroke-package": Boxes,
  "stroke-widget": Settings,
  "stroke-form": ClipboardList,
  "stroke-delivered": History,
  "stroke-file": FileText,
  "stroke-user": User,
  "stroke-activity": Activity,
  "stroke-table": Layers,
  "stroke-plus": PlusCircle,
  "stroke-approval": ClipboardCheck,
};

function formatShortLabel(label: string): string {
  if (label === "Scan Incoming") return "Incoming";
  if (label === "Scan Outgoing") return "Outgoing";
  if (label === "Material Stock" || label === "Production Material Stock") return "Stock";
  if (label === "Dashboard") return "Dashboard";
  if (label === "Settings" || label === "Setting") return "Settings";
  if (label === "Home") return "Home";
  if (label === "Approval") return "Approval";
  if (label === "History") return "History";
  if (label === "Profile") return "Profile";
  if (label === "PR Approvals" || label === "Approval Request (PR)") return "PR Approvals";
  if (label === "Create New PR" || label === "Buat PR Baru") return "New PR";
  return label
    .replace(" Receiving", "")
    .replace(" Dashboard", "")
    .replace(" Input", "")
    .replace(" Material", "");
}

export default function BottomNavigation({
  items,
  className = "",
  hideOnDetailPr = false,
  profileSheet,
}: {
  items: NavItem[];
  className?: string;
  hideOnDetailPr?: boolean;
  profileSheet?: ProfileSheetInfo;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  const { theme, setTheme } = useTheme();
  const [profileOpen, setProfileOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  if (
    hideOnDetailPr &&
    pathname.startsWith("/purchasing/purchase-requests/") &&
    pathname !== "/purchasing/purchase-requests/new"
  ) {
    return null;
  }

  const avatarInitial = (profileSheet?.name || profileSheet?.username || "U")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <>
      <nav
        aria-label="Bottom Navigation"
        className={`print:hidden fixed bottom-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-md border-t border-border shadow-[0_-4px_16px_rgba(0,0,0,0.04)] ${className}`}
        style={{
          paddingBottom: "max(0.4rem, env(safe-area-inset-bottom, 0.4rem))",
        }}
      >
        <div className="max-w-md mx-auto flex items-center justify-around px-1 h-14 sm:h-16">
          {items.map((item) => {
            const IconComponent = iconMap[item.icon] || Home;
            const isProfileItem = item.href === "#profile";

            let isActive = false;
            if (isProfileItem) {
              isActive = profileOpen;
            } else if (item.href === "/warehouse") {
              isActive = pathname === "/warehouse";
            } else if (item.href === "/warehouse/settings") {
              isActive =
                pathname.startsWith("/warehouse/settings") ||
                pathname.startsWith("/warehouse/manual") ||
                pathname.startsWith("/warehouse/history");
            } else if (item.href === "/purchasing/purchase-requests?tab=history") {
              isActive =
                pathname === "/purchasing/purchase-requests" && currentTab === "history";
            } else if (item.href === "/purchasing/purchase-requests") {
              isActive =
                (pathname === item.href && currentTab !== "history") ||
                (pathname.startsWith("/purchasing/purchase-requests/") &&
                  !pathname.startsWith("/purchasing/purchase-requests/new"));
            } else if (item.href === "/department") {
              isActive = pathname === "/department";
            } else {
              isActive =
                pathname === item.href ||
                (item.href !== "/warehouse" && pathname.startsWith(item.href));
            }

            const shortLabel = formatShortLabel(item.label);

            if (isProfileItem) {
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className={`flex-1 flex flex-col items-center justify-center py-1 px-0.5 min-w-0 transition-all duration-150 select-none group cursor-pointer ${
                    isActive
                      ? "text-primary font-bold"
                      : "text-muted-foreground hover:text-foreground active:scale-95"
                  }`}
                >
                  <div
                    className={`relative flex items-center justify-center p-1 rounded-full transition-colors ${
                      isActive ? "bg-primary/10 text-primary" : "group-hover:bg-muted"
                    }`}
                  >
                    <IconComponent
                      className={`w-5 h-5 transition-transform duration-150 ${
                        isActive ? "scale-105 stroke-[2.3]" : "stroke-[1.8]"
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[10px] leading-none tracking-tight truncate max-w-full mt-0.5 ${
                      isActive ? "font-bold text-primary" : "font-medium text-muted-foreground"
                    }`}
                  >
                    {shortLabel}
                  </span>
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 flex flex-col items-center justify-center py-1 px-0.5 min-w-0 transition-all duration-150 select-none group cursor-pointer ${
                  isActive
                    ? "text-primary font-bold"
                    : "text-muted-foreground hover:text-foreground active:scale-95"
                }`}
              >
                <div
                  className={`relative flex items-center justify-center p-1 rounded-full transition-colors ${
                    isActive ? "bg-primary/10 text-primary" : "group-hover:bg-muted"
                  }`}
                >
                  <IconComponent
                    className={`w-5 h-5 transition-transform duration-150 ${
                      isActive ? "scale-105 stroke-[2.3]" : "stroke-[1.8]"
                    }`}
                  />
                </div>
                <span
                  className={`text-[10px] leading-none tracking-tight truncate max-w-full mt-0.5 ${
                    isActive ? "font-bold text-primary" : "font-medium text-muted-foreground"
                  }`}
                >
                  {shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Profile Bottom Sheet */}
      {profileOpen && profileSheet && (
        <div
          className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 ${className}`}
          onClick={() => setProfileOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card text-card-foreground border-t border-border rounded-t-3xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))] shadow-2xl space-y-5 animate-in slide-in-from-bottom duration-200"
          >
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-12 rounded-2xl bg-primary/15 border border-primary/25 text-primary font-bold text-lg flex items-center justify-center shrink-0">
                  {avatarInitial}
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground truncate">
                    {profileSheet.name || profileSheet.username}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    @{profileSheet.username} · {profileSheet.roleLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {profileSheet.departments.length > 0 && (
              <div className="rounded-2xl border border-border bg-muted/40 p-3.5 space-y-2">
                <p className="text-[11px] font-semibold text-muted-foreground">
                  Authorized Departments
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profileSheet.departments.map((dept) => (
                    <span
                      key={dept}
                      className="px-2.5 py-1 rounded-lg bg-card border border-border text-xs font-semibold text-foreground"
                    >
                      {dept}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">App Appearance</p>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 border border-border p-1">
                {[
                  { id: "light" as const, label: "Light", icon: Sun },
                  { id: "dark" as const, label: "Dark", icon: Moon },
                  { id: "system" as const, label: "System", icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`min-h-10 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        active
                          ? "bg-card text-foreground shadow-xs border border-border"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setSecurityOpen(true);
              }}
              className="min-h-11 w-full rounded-xl border border-border bg-muted/40 hover:bg-muted text-foreground text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#3279E5]" />
              <span>Security &amp; 2FA</span>
            </button>

            <form action={profileSheet.logoutAction}>
              <button
                type="submit"
                className="min-h-11 w-full rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </form>
          </div>
        </div>
      )}
      <SecurityMfaDialog open={securityOpen} onOpenChange={setSecurityOpen} />
    </>
  );
}
