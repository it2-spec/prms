import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Box,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FilePenLine,
  FileText,
  History,
  Package,
  Plus,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { formatAccountingNumber } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type DashboardPOStage =
  | "NEEDS_CONFIRMATION"
  | "READY_TO_SHIP"
  | "IN_DELIVERY"
  | "COMPLETED"
  | "CANCELLED";

function resolveSupplierStage(params: {
  status: string;
  supplierAcceptedAt: Date | null;
  totalOrderedQty: number;
  totalDeliveredQty: number;
}): DashboardPOStage {
  const { status, supplierAcceptedAt, totalOrderedQty, totalDeliveredQty } = params;
  if (status === "CLOSED" || status === "RECEIVED") {
    return "COMPLETED";
  }
  if (status === "CANCELLED") {
    return "CANCELLED";
  }
  if (!supplierAcceptedAt) {
    return "NEEDS_CONFIRMATION";
  }
  if (totalDeliveredQty < totalOrderedQty) {
    return "READY_TO_SHIP";
  }
  return "IN_DELIVERY";
}

function formatFullDateId(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatShortDateId(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

const DELIVERY_STATUS_META: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  CREATED: {
    label: "Pending Shipment",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-500",
  },
  SENT: {
    label: "In Transit",
    badgeClass:
      "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    dotClass: "bg-blue-500",
  },
  ARRIVED: {
    label: "Arrived",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    dotClass: "bg-emerald-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    dotClass: "bg-rose-500",
  },
};

export default async function SupplierDashboard() {
  const { user, dbUser } = await getSessionUser();
  if (!user || user.role !== "SUPPLIER" || !dbUser?.supplierId) redirect("/login");

  const supplierId = dbUser.supplierId;

  const [rawPOs, recentDeliveries, activeDeliveryCount] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: {
        supplierId,
        status: { not: "DRAFT" },
      },
      orderBy: [{ poDate: "desc" }, { createdAt: "desc" }],
      include: {
        warehouse: { select: { name: true } },
        details: {
          include: {
            item: { select: { unit: true } },
          },
        },
      },
    }),
    prisma.delivery.findMany({
      where: { supplierId },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        purchaseOrder: { select: { id: true, poNumber: true } },
        details: {
          include: {
            item: { select: { unit: true } },
          },
        },
      },
    }),
    prisma.delivery.count({
      where: {
        supplierId,
        status: { in: ["CREATED", "SENT"] },
      },
    }),
  ]);

  const posWithStage = rawPOs.map((po) => {
    const totalOrderedQty = po.details.reduce((sum, d) => sum + d.qty, 0);
    const totalDeliveredQty = po.details.reduce((sum, d) => sum + d.deliveredQty, 0);
    const stage = resolveSupplierStage({
      status: po.status,
      supplierAcceptedAt: po.supplierAcceptedAt,
      totalOrderedQty,
      totalDeliveredQty,
    });
    const primaryUnit = po.details[0]?.unit || po.details[0]?.item.unit || "Pcs";
    return {
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate,
      warehouseName: po.warehouse?.name || "-",
      itemCount: po.details.length,
      totalOrderedQty,
      outstandingQty: Math.max(0, totalOrderedQty - totalDeliveredQty),
      primaryUnit,
      stage,
    };
  });

  const needsConfirmationPOs = posWithStage.filter(
    (p) => p.stage === "NEEDS_CONFIRMATION"
  );
  const readyToShipPOs = posWithStage.filter((p) => p.stage === "READY_TO_SHIP");
  const completedPOs = posWithStage.filter((p) => p.stage === "COMPLETED");

  const actionablePOs = [...needsConfirmationPOs, ...readyToShipPOs].slice(0, 5);
  const pendingActionTotal = needsConfirmationPOs.length + readyToShipPOs.length;
  const topActionPO = actionablePOs[0] ?? null;

  const supplierDisplayName = dbUser.supplier?.name || user.name || "Supplier";
  const todayLabel = formatFullDateId(new Date());

  const kpiCards = [
    {
      title: "Needs Confirmation",
      count: needsConfirmationPOs.length,
      subtitle: "Awaiting PO acceptance",
      href: "/supplier/purchase-orders",
      icon: FileText,
      iconWrapClass:
        "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
    },
    {
      title: "Ready to Ship",
      count: readyToShipPOs.length,
      subtitle: "POs ready for delivery",
      href: "/supplier/purchase-orders",
      icon: Package,
      iconWrapClass:
        "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25",
    },
    {
      title: "Active Deliveries",
      count: activeDeliveryCount,
      subtitle: "Shipments in progress",
      href: "/supplier/deliveries",
      icon: Truck,
      iconWrapClass:
        "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
    },
    {
      title: "Completed POs",
      count: completedPOs.length,
      subtitle: "Fulfilled purchase orders",
      href: "/supplier/purchase-orders",
      icon: CheckCircle2,
      iconWrapClass:
        "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    },
  ];

  const quickActions = [
    {
      title: "Purchase Orders",
      subtitle: "View and manage all POs",
      href: "/supplier/purchase-orders",
      icon: FileText,
      iconWrapClass:
        "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    },
    {
      title: "Create Delivery",
      subtitle: "Create delivery note and QR code",
      href: "/supplier/deliveries/new",
      icon: Truck,
      iconWrapClass:
        "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    },
    {
      title: "Delivery History",
      subtitle: "Track shipment status and history",
      href: "/supplier/deliveries",
      icon: History,
      iconWrapClass:
        "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    },
  ];

  return (
    <div className="w-full space-y-6 pb-10">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{todayLabel}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight truncate">
            Welcome, {supplierDisplayName}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Here is a summary of your purchasing and delivery activity.
          </p>
        </div>

        <Link href="/supplier/deliveries/new" className="shrink-0">
          <Button className="h-9 px-4 gap-1.5 text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Create Delivery</span>
          </Button>
        </Link>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className="group bg-card text-card-foreground border border-border hover:border-primary/40 rounded-2xl p-4 shadow-xs transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`size-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${card.iconWrapClass}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted-foreground truncate">
                    {card.title}
                  </p>
                  <p className="text-2xl font-bold text-foreground tabular-nums leading-tight mt-0.5">
                    {formatAccountingNumber(card.count, 0)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    {card.subtitle}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>
          );
        })}
      </div>

      {/* Smart Status Banner */}
      {pendingActionTotal === 0 ? (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.08] dark:bg-emerald-500/10 px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="size-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground leading-snug">
                No pending tasks
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                All of your POs and deliveries are up to date.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex size-11 rounded-xl bg-emerald-500/15 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] dark:bg-amber-500/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="size-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground leading-snug">
                {formatAccountingNumber(pendingActionTotal, 0)}{" "}
                {pendingActionTotal === 1 ? "PO requires" : "POs require"} your action
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {[
                  needsConfirmationPOs.length > 0
                    ? `${needsConfirmationPOs.length} ${needsConfirmationPOs.length === 1 ? "PO needs" : "POs need"} confirmation & signature`
                    : null,
                  readyToShipPOs.length > 0
                    ? `${readyToShipPOs.length} ${readyToShipPOs.length === 1 ? "PO is" : "POs are"} ready for delivery`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>

          {topActionPO && (
            <Link
              href={
                topActionPO.stage === "NEEDS_CONFIRMATION"
                  ? `/supplier/purchase-orders/${topActionPO.id}`
                  : `/supplier/deliveries/new?po=${topActionPO.id}`
              }
              className="shrink-0"
            >
              <Button size="sm" className="h-9 px-4 gap-1.5 text-xs font-semibold cursor-pointer">
                {topActionPO.stage === "NEEDS_CONFIRMATION" ? (
                  <>
                    <FilePenLine className="w-3.5 h-3.5" />
                    <span>Review &amp; Sign PO</span>
                  </>
                ) : (
                  <>
                    <Truck className="w-3.5 h-3.5" />
                    <span>Create Delivery</span>
                  </>
                )}
              </Button>
            </Link>
          )}
        </div>
      )}

      {/* Quick Actions */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="group bg-card text-card-foreground border border-border hover:border-primary/40 rounded-2xl p-4 shadow-xs transition-all flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`size-10 rounded-xl border flex items-center justify-center shrink-0 ${item.iconWrapClass}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground leading-tight truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* Bottom 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Card: Action Required POs */}
        <section className="bg-card text-card-foreground border border-border rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4">
            <h2 className="text-sm font-bold text-foreground">POs Requiring Action</h2>
            <Link
              href="/supplier/purchase-orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
            >
              <span>View all POs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {actionablePOs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="size-12 rounded-2xl bg-muted/60 border border-border flex items-center justify-center text-muted-foreground mb-3">
                <ClipboardList className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-foreground">No pending POs</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                There are currently no purchase orders requiring your action.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {actionablePOs.map((po) => {
                const isConfirm = po.stage === "NEEDS_CONFIRMATION";
                return (
                  <div
                    key={po.id}
                    className="rounded-xl border border-border bg-muted/20 hover:bg-muted/40 p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`size-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          isConfirm
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/supplier/purchase-orders/${po.id}`}
                            className="font-mono text-sm font-bold text-foreground hover:text-primary transition-colors"
                          >
                            {po.poNumber}
                          </Link>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                              isConfirm
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                            }`}
                          >
                            {isConfirm ? "Needs Confirmation" : "Ready to Ship"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            {formatShortDateId(po.poDate)}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Package className="w-3 h-3 shrink-0" />
                            {po.itemCount} {po.itemCount === 1 ? "item" : "items"}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Box className="w-3 h-3 shrink-0" />
                            {formatAccountingNumber(
                              isConfirm ? po.totalOrderedQty : po.outstandingQty,
                              0
                            )}{" "}
                            {po.primaryUnit}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Link
                      href={
                        isConfirm
                          ? `/supplier/purchase-orders/${po.id}`
                          : `/supplier/deliveries/new?po=${po.id}`
                      }
                      className="shrink-0"
                    >
                      <Button
                        type="button"
                        size="sm"
                        variant={isConfirm ? "default" : "outline"}
                        className="h-8 px-3 gap-1.5 text-xs font-semibold cursor-pointer w-full sm:w-auto"
                      >
                        {isConfirm ? (
                          <>
                            <FilePenLine className="w-3.5 h-3.5" />
                            <span>Review &amp; Sign</span>
                          </>
                        ) : (
                          <>
                            <Truck className="w-3.5 h-3.5" />
                            <span>Create Delivery</span>
                          </>
                        )}
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Card: Recent Deliveries */}
        <section className="bg-card text-card-foreground border border-border rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4">
            <h2 className="text-sm font-bold text-foreground">Recent Deliveries</h2>
            <Link
              href="/supplier/deliveries"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
            >
              <span>View all deliveries</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentDeliveries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="size-12 rounded-2xl bg-muted/60 border border-border flex items-center justify-center text-muted-foreground mb-3">
                <Truck className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-foreground">No deliveries yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Deliveries and delivery notes you create will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentDeliveries.map((d) => {
                const totalQty = d.details.reduce((sum, det) => sum + det.qty, 0);
                const units = new Set(d.details.map((det) => det.item.unit || "Pcs"));
                const qtyUnit = units.size === 1 ? Array.from(units)[0] : "units";
                const statusMeta = DELIVERY_STATUS_META[d.status] || {
                  label: d.status,
                  badgeClass: "bg-muted text-muted-foreground border-border",
                  dotClass: "bg-muted-foreground",
                };

                return (
                  <Link
                    key={d.id}
                    href="/supplier/deliveries"
                    className="group rounded-xl border border-border bg-muted/20 hover:bg-muted/40 p-3.5 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="size-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="font-mono text-sm font-bold text-foreground">
                          {d.deliveryNumber}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground truncate">
                          {d.purchaseOrder.poNumber} · {d.suratJalan}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            {formatShortDateId(d.shipDate)}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Package className="w-3 h-3 shrink-0" />
                            {d.details.length} {d.details.length === 1 ? "item" : "items"}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Box className="w-3 h-3 shrink-0" />
                            {formatAccountingNumber(totalQty, 0)} {qtyUnit}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {d.status === "ARRIVED" ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <span className={`size-1.5 rounded-full ${statusMeta.dotClass}`} />
                        )}
                        <span>{statusMeta.label}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
