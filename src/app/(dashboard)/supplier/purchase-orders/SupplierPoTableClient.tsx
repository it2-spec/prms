"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  ExternalLink,
  FilePenLine,
  FileText,
  MoreHorizontal,
  Package,
  QrCode,
  Search,
  Truck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatAccountingNumber } from "@/lib/format";

export type SupplierPOStage =
  | "NEEDS_CONFIRMATION"
  | "READY_TO_SHIP"
  | "IN_DELIVERY"
  | "COMPLETED"
  | "CANCELLED";

export type SupplierPOItem = {
  id: string;
  poNumber: string;
  poDate: string;
  status: string;
  stage: SupplierPOStage;
  notes: string | null;
  warehouseName: string;
  totalItems: number;
  totalOrderedQty: number;
  totalDeliveredQty: number;
  totalReceivedQty: number;
  outstandingQty: number;
  isDeliverable: boolean;
  supplierAcceptedAt: string | null;
  supplierAcceptedByName: string | null;
  primaryUnit: string;
  items: Array<{
    id: string;
    name: string;
    code: string;
    qty: number;
    deliveredQty: number;
    receivedQty: number;
    unit: string | null;
  }>;
  deliveries: Array<{
    id: string;
    deliveryNumber: string;
    suratJalan: string;
    shipDate: string;
    status: string;
  }>;
};

type StageTabKey = "ALL" | "NEEDS_CONFIRMATION" | "READY_TO_SHIP" | "IN_DELIVERY" | "COMPLETED";

const STAGE_META: Record<
  SupplierPOStage,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  NEEDS_CONFIRMATION: {
    label: "Needs Confirmation",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  READY_TO_SHIP: {
    label: "Ready to Ship",
    dotClass: "bg-blue-500",
    badgeClass:
      "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  },
  IN_DELIVERY: {
    label: "In Delivery",
    dotClass: "bg-violet-500",
    badgeClass:
      "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
  COMPLETED: {
    label: "Completed",
    dotClass: "bg-emerald-500",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  CANCELLED: {
    label: "Cancelled",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
};

function formatDateShort(d: string | null | undefined): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(d));
}

function formatDateTimeShort(d: string | null | undefined): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function SupplierPoTableClient({
  supplierName,
  purchaseOrders,
}: {
  supplierName: string;
  purchaseOrders: SupplierPOItem[];
}) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<StageTabKey>("ALL");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<"DESC" | "ASC" | "30D" | "90D">("DESC");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [activePoId, setActivePoId] = useState<string | null>(
    purchaseOrders[0]?.id ?? null
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [detailSubTab, setDetailSubTab] = useState<"INFO" | "ITEMS" | "DOCS">("INFO");

  const counts = useMemo(() => {
    return {
      ALL: purchaseOrders.length,
      NEEDS_CONFIRMATION: purchaseOrders.filter((p) => p.stage === "NEEDS_CONFIRMATION").length,
      READY_TO_SHIP: purchaseOrders.filter((p) => p.stage === "READY_TO_SHIP").length,
      IN_DELIVERY: purchaseOrders.filter((p) => p.stage === "IN_DELIVERY").length,
      COMPLETED: purchaseOrders.filter((p) => p.stage === "COMPLETED").length,
    };
  }, [purchaseOrders]);

  const warehouseOptions = useMemo(() => {
    const names = Array.from(new Set(purchaseOrders.map((p) => p.warehouseName).filter(Boolean)));
    return names.sort((a, b) => a.localeCompare(b));
  }, [purchaseOrders]);

  const filteredPOs = useMemo(() => {
    const now = Date.now();
    const q = search.trim().toLowerCase();

    const list = purchaseOrders.filter((po) => {
      if (activeTab !== "ALL" && po.stage !== activeTab) return false;
      if (warehouseFilter !== "ALL" && po.warehouseName !== warehouseFilter) return false;

      if (dateFilter === "30D" || dateFilter === "90D") {
        const days = dateFilter === "30D" ? 30 : 90;
        const poTime = new Date(po.poDate).getTime();
        if (now - poTime > days * 24 * 60 * 60 * 1000) return false;
      }

      if (q) {
        const itemMatch = po.items.some(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            it.code.toLowerCase().includes(q)
        );
        const matches =
          po.poNumber.toLowerCase().includes(q) ||
          po.warehouseName.toLowerCase().includes(q) ||
          (po.notes && po.notes.toLowerCase().includes(q)) ||
          itemMatch;
        if (!matches) return false;
      }

      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const diff = new Date(a.poDate).getTime() - new Date(b.poDate).getTime();
      return dateFilter === "ASC" ? diff : -diff;
    });

    return sorted;
  }, [purchaseOrders, activeTab, warehouseFilter, dateFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPOs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedPOs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPOs.slice(start, start + pageSize);
  }, [filteredPOs, safePage, pageSize]);

  const activePo = useMemo(
    () => purchaseOrders.find((p) => p.id === activePoId) ?? null,
    [purchaseOrders, activePoId]
  );

  const selectedPOs = useMemo(
    () => purchaseOrders.filter((p) => selectedIds.includes(p.id)),
    [purchaseOrders, selectedIds]
  );

  const allPagedSelected =
    pagedPOs.length > 0 && pagedPOs.every((p) => selectedIds.includes(p.id));

  function switchTab(tab: StageTabKey) {
    setActiveTab(tab);
    setPage(1);
  }

  function toggleSelectAllPaged() {
    if (allPagedSelected) {
      const pagedSet = new Set(pagedPOs.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !pagedSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...pagedPOs.map((p) => p.id)]);
      setSelectedIds(Array.from(merged));
    }
  }

  function toggleRowSelection(poId: string) {
    setSelectedIds((prev) =>
      prev.includes(poId) ? prev.filter((id) => id !== poId) : [...prev, poId]
    );
  }

  function handleExportCsv() {
    const source = selectedPOs.length > 0 ? selectedPOs : filteredPOs;
    if (source.length === 0) return;

    const headers = [
      "PO No.",
      "PO Date",
      "Destination Warehouse",
      "Item Count",
      "Total Ordered Qty",
      "Delivered Qty",
      "Warehouse Received Qty",
      "Unit",
      "Supplier Status",
      "PO Status",
      "Notes",
    ];

    const rowsCsv = source.map((po) => [
      po.poNumber,
      formatDateShort(po.poDate),
      po.warehouseName,
      po.totalItems,
      po.totalOrderedQty,
      po.totalDeliveredQty,
      po.totalReceivedQty,
      po.primaryUnit,
      STAGE_META[po.stage].label,
      po.status,
      po.notes || "-",
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rowsCsv]
        .map((r) => r.map(escapeCsvCell).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `supplier-po-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const kpiCards: Array<{
    key: Exclude<StageTabKey, "ALL">;
    label: string;
    count: number;
    hint: string;
    icon: typeof FilePenLine;
    cardTint: string;
    iconWrap: string;
  }> = [
    {
      key: "NEEDS_CONFIRMATION",
      label: "Needs Confirmation",
      count: counts.NEEDS_CONFIRMATION,
      hint: "Review and sign PO",
      icon: FilePenLine,
      cardTint: "bg-amber-500/5 border-amber-500/25 hover:border-amber-500/50",
      iconWrap: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    },
    {
      key: "READY_TO_SHIP",
      label: "Ready to Ship",
      count: counts.READY_TO_SHIP,
      hint: "Create delivery document",
      icon: Truck,
      cardTint: "bg-blue-500/5 border-blue-500/25 hover:border-blue-500/50",
      iconWrap: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
    },
    {
      key: "IN_DELIVERY",
      label: "In Delivery",
      count: counts.IN_DELIVERY,
      hint: "Awaiting receiving",
      icon: Package,
      cardTint: "bg-violet-500/5 border-violet-500/25 hover:border-violet-500/50",
      iconWrap: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
    },
    {
      key: "COMPLETED",
      label: "Completed",
      count: counts.COMPLETED,
      hint: "Fulfilled order history",
      icon: CheckCircle2,
      cardTint: "bg-emerald-500/5 border-emerald-500/25 hover:border-emerald-500/50",
      iconWrap: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    },
  ];

  const firstSelectedForSign =
    selectedPOs.find((p) => p.stage === "NEEDS_CONFIRMATION") ?? selectedPOs[0];
  const firstSelectedDeliverable = selectedPOs.find((p) => p.isDeliverable);

  function renderDetailPanelContent(po: SupplierPOItem) {
    const meta = STAGE_META[po.stage];
    const deliverPct =
      po.totalOrderedQty > 0
        ? Math.min(100, Math.round((po.totalDeliveredQty / po.totalOrderedQty) * 100))
        : 0;

    const latestDeliveryDate = po.deliveries[0]?.shipDate ?? null;

    const timelineSteps = [
      {
        title: "Needs Confirmation",
        desc: po.supplierAcceptedAt
          ? `Confirmed by ${po.supplierAcceptedByName || supplierName}`
          : "Awaiting supplier confirmation",
        date: po.supplierAcceptedAt || po.poDate,
        done: Boolean(po.supplierAcceptedAt) || po.stage === "COMPLETED",
        current: po.stage === "NEEDS_CONFIRMATION",
      },
      {
        title: "Ready to Ship",
        desc: "Create delivery document",
        date: po.totalDeliveredQty > 0 ? latestDeliveryDate : null,
        done: po.stage === "IN_DELIVERY" || po.stage === "COMPLETED",
        current: po.stage === "READY_TO_SHIP",
      },
      {
        title: "In Delivery",
        desc: "Items are in transit to destination warehouse",
        date: po.deliveries.length > 0 ? latestDeliveryDate : null,
        done: po.stage === "COMPLETED",
        current: po.stage === "IN_DELIVERY",
      },
      {
        title: "Completed",
        desc: "All items have been received",
        date: po.stage === "COMPLETED" ? latestDeliveryDate : null,
        done: po.stage === "COMPLETED",
        current: po.stage === "COMPLETED",
      },
    ];

    return (
      <div className="flex flex-col h-full">
        {/* Panel Header */}
        <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-bold text-foreground">Purchase Order Details</p>
            <div>
              <h2 className="text-lg font-bold font-mono text-foreground tracking-tight break-all">
                {po.poNumber}
              </h2>
              <span
                className={`mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
              >
                <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
                {meta.label}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-y-1 text-xs pt-1">
              <span className="text-muted-foreground">PO Date</span>
              <span className="font-medium text-foreground">{formatDateShort(po.poDate)}</span>
              <span className="text-muted-foreground">Destination</span>
              <span className="font-medium text-foreground">{po.warehouseName}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              setActivePoId(null);
              setMobileDrawerOpen(false);
            }}
            aria-label="Close detail panel"
            className="shrink-0"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 border-b border-border flex items-center gap-5 text-xs">
          {[
            { id: "INFO" as const, label: "Overview" },
            { id: "ITEMS" as const, label: `Items (${po.items.length})` },
            { id: "DOCS" as const, label: `Documents (${po.deliveries.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDetailSubTab(t.id)}
              className={`py-2.5 border-b-2 transition cursor-pointer ${
                detailSubTab === t.id
                  ? "border-foreground text-foreground font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {detailSubTab === "INFO" && (
            <>
              {/* PO Summary */}
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <FileText className="w-4 h-4 text-muted-foreground" />
                  <span>PO Summary</span>
                </div>

                <div className="grid grid-cols-[110px_1fr] gap-y-2 items-center">
                  <span className="text-muted-foreground">Total Items</span>
                  <span className="font-semibold text-foreground">
                    {po.totalItems} {po.totalItems === 1 ? "item" : "items"}
                  </span>

                  <span className="text-muted-foreground">Total Qty</span>
                  <span className="font-semibold text-foreground">
                    {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit}
                  </span>

                  <span className="text-muted-foreground">Delivery Status</span>
                  <div className="space-y-1.5">
                    <span className="font-semibold text-foreground">
                      {formatAccountingNumber(po.totalDeliveredQty, 0)} /{" "}
                      {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit} ({deliverPct}%)
                    </span>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          deliverPct >= 100
                            ? "bg-emerald-500"
                            : deliverPct > 0
                            ? "bg-blue-500"
                            : "bg-muted-foreground/30"
                        }`}
                        style={{ width: `${deliverPct}%` }}
                      />
                    </div>
                  </div>

                  <span className="text-muted-foreground self-start">Notes</span>
                  <span className="text-foreground break-words">{po.notes || "-"}</span>
                </div>
              </div>

              {/* Process Timeline */}
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ClipboardCheck className="w-4 h-4 text-muted-foreground" />
                  <span>Process Timeline</span>
                </div>

                <div className="space-y-3.5 pl-1">
                  {timelineSteps.map((step, idx) => (
                    <div key={step.title} className="relative flex items-start gap-3">
                      {idx < timelineSteps.length - 1 && (
                        <span
                          aria-hidden
                          className={`absolute left-[9px] top-5 w-px h-[calc(100%+4px)] ${
                            step.done ? "bg-emerald-500/40" : "bg-border"
                          }`}
                        />
                      )}
                      <span
                        className={`mt-0.5 size-[19px] rounded-full border flex items-center justify-center shrink-0 ${
                          step.done
                            ? "bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400"
                            : step.current
                            ? "bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400"
                            : "bg-background border-border text-muted-foreground"
                        }`}
                      >
                        {step.done ? (
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        ) : step.current ? (
                          <span className="size-2 rounded-full bg-amber-500" />
                        ) : (
                          <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground leading-tight">{step.title}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{step.desc}</p>
                        {step.date && (step.done || step.current) && (
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {formatDateTimeShort(step.date)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {detailSubTab === "ITEMS" && (
            <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
              {po.items.map((it) => {
                const pct =
                  it.qty > 0 ? Math.min(100, Math.round((it.deliveredQty / it.qty) * 100)) : 0;
                return (
                  <div key={it.id} className="p-3 bg-card text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground leading-snug break-words">
                          {it.name}
                        </p>
                        <p className="text-[11px] font-mono text-muted-foreground">{it.code}</p>
                      </div>
                      <span className="font-semibold text-foreground shrink-0">
                        {formatAccountingNumber(it.qty, 0)} {it.unit || po.primaryUnit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                      <span>
                        Delivered: {formatAccountingNumber(it.deliveredQty, 0)} · Received:{" "}
                        {formatAccountingNumber(it.receivedQty, 0)}
                      </span>
                      <span className="font-semibold text-foreground">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {detailSubTab === "DOCS" && (
            <div className="space-y-3 text-xs">
              <Link
                href={`/supplier/purchase-orders/${po.id}`}
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-border bg-muted/30 hover:bg-muted/60 transition"
              >
                <div>
                  <p className="font-semibold text-foreground">Full PO Page &amp; Signature</p>
                  <p className="text-[11px] text-muted-foreground">{po.poNumber}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
              </Link>

              <Link
                href={`/purchasing/purchase-orders/${po.id}/print?auto=true`}
                target="_blank"
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-border bg-muted/30 hover:bg-muted/60 transition"
              >
                <div>
                  <p className="font-semibold text-foreground">Download / Print PO (PDF)</p>
                  <p className="text-[11px] text-muted-foreground">Official PO document print preview</p>
                </div>
                <Download className="w-4 h-4 text-muted-foreground shrink-0" />
              </Link>

              {po.deliveries.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-border text-center text-muted-foreground">
                  No delivery notes have been created for this PO yet.
                </div>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {po.deliveries.map((del) => (
                    <div
                      key={del.id}
                      className="p-3 bg-card flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-foreground">
                          DN: {del.suratJalan}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {del.deliveryNumber} · {formatDateShort(del.shipDate)}
                        </p>
                      </div>
                      <Link href={`/supplier/deliveries/${del.id}/qr`}>
                        <Button variant="outline" size="xs" className="gap-1 cursor-pointer">
                          <QrCode className="w-3 h-3" />
                          QR
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Panel Footer */}
        <div className="p-4 border-t border-border bg-muted/20 space-y-2">
          {po.stage === "NEEDS_CONFIRMATION" ? (
            <Link href={`/supplier/purchase-orders/${po.id}`} className="block">
              <Button className="w-full h-9 gap-1.5 font-semibold cursor-pointer">
                <FilePenLine className="w-4 h-4" />
                Review &amp; Sign PO
              </Button>
            </Link>
          ) : po.isDeliverable ? (
            <Link href={`/supplier/deliveries/new?po=${po.id}`} className="block">
              <Button className="w-full h-9 gap-1.5 font-semibold cursor-pointer">
                <Truck className="w-4 h-4" />
                Create Delivery
              </Button>
            </Link>
          ) : (
            <Link href={`/supplier/purchase-orders/${po.id}`} className="block">
              <Button className="w-full h-9 gap-1.5 font-semibold cursor-pointer">
                <ExternalLink className="w-4 h-4" />
                Open PO Page
              </Button>
            </Link>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setActivePoId(null);
              setMobileDrawerOpen(false);
            }}
            className="w-full h-9 cursor-pointer"
          >
            Close
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col xl:flex-row gap-5 items-start">
      {/* Main Content */}
      <div className="flex-1 min-w-0 w-full space-y-5">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Purchase Orders
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Manage purchase orders, confirm acceptance, and create deliveries to PT. Sakae Riken Indonesia ({supplierName}).
            </p>
          </div>
        </div>

        {/* 4 Clickable KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const isSelected = activeTab === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => switchTab(isSelected ? "ALL" : card.key)}
                className={`text-left rounded-2xl border p-4 transition cursor-pointer flex flex-col justify-between gap-3 ${
                  card.cardTint
                } ${isSelected ? "ring-2 ring-primary/30" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`size-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconWrap}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {card.label}
                    </p>
                    <p className="text-2xl font-bold text-foreground leading-tight mt-0.5">
                      {formatAccountingNumber(card.count, 0)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                  <span className="truncate">{card.hint}</span>
                  <span className="size-5 rounded-full bg-background/80 border border-border flex items-center justify-center shrink-0">
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Underline Status Tabs */}
        <div className="border-b border-border overflow-x-auto">
          <div className="flex items-center gap-6 min-w-max">
            {[
              { key: "ALL" as const, label: "All POs", count: counts.ALL },
              {
                key: "NEEDS_CONFIRMATION" as const,
                label: "Needs Confirmation",
                count: counts.NEEDS_CONFIRMATION,
              },
              {
                key: "READY_TO_SHIP" as const,
                label: "Ready to Ship",
                count: counts.READY_TO_SHIP,
              },
              {
                key: "IN_DELIVERY" as const,
                label: "In Delivery",
                count: counts.IN_DELIVERY,
              },
              {
                key: "COMPLETED" as const,
                label: "Completed",
                count: counts.COMPLETED,
              },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => switchTab(tab.key)}
                  className={`pb-2.5 text-xs border-b-2 transition inline-flex items-center gap-2 cursor-pointer ${
                    active
                      ? "border-foreground text-foreground font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  <Badge
                    variant={active ? "secondary" : "outline"}
                    className="h-5 px-1.5 text-[10px] font-semibold"
                  >
                    {formatAccountingNumber(tab.count, 0)}
                  </Badge>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search, Filter & Export Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search PO number, item, or warehouse..."
              className="pl-9 h-9 bg-background"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value as "DESC" | "ASC" | "30D" | "90D");
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-input bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 cursor-pointer"
            >
              <option value="DESC">PO Date: Newest</option>
              <option value="ASC">PO Date: Oldest</option>
              <option value="30D">Last 30 Days</option>
              <option value="90D">Last 90 Days</option>
            </select>

            <select
              value={warehouseFilter}
              onChange={(e) => {
                setWarehouseFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-input bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 cursor-pointer"
            >
              <option value="ALL">Destination: All</option>
              {warehouseOptions.map((wh) => (
                <option key={wh} value={wh}>
                  {wh}
                </option>
              ))}
            </select>

            <select
              value={activeTab}
              onChange={(e) => switchTab(e.target.value as StageTabKey)}
              className="h-9 px-3 rounded-lg border border-input bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 cursor-pointer"
            >
              <option value="ALL">Status: All</option>
              <option value="NEEDS_CONFIRMATION">Needs Confirmation</option>
              <option value="READY_TO_SHIP">Ready to Ship</option>
              <option value="IN_DELIVERY">In Delivery</option>
              <option value="COMPLETED">Completed</option>
            </select>

            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={handleExportCsv}
              disabled={filteredPOs.length === 0}
              className="h-9 px-3 gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </Button>
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-card text-card-foreground border border-border rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={allPagedSelected}
                      onChange={toggleSelectAllPaged}
                      aria-label="Select all rows on this page"
                      className="rounded border-input accent-primary cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setDateFilter((prev) => (prev === "ASC" ? "DESC" : "ASC"))
                      }
                      className="inline-flex items-center gap-1 hover:text-foreground transition cursor-pointer"
                    >
                      <span>PO No.</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">PO Date</th>
                  <th className="px-3 py-3 whitespace-nowrap">Destination Warehouse</th>
                  <th className="px-3 py-3 whitespace-nowrap">Item Summary</th>
                  <th className="px-3 py-3 whitespace-nowrap min-w-[165px]">Delivery Progress</th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="pl-3 pr-4 py-3 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pagedPOs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground text-xs">
                      {search || activeTab !== "ALL" || warehouseFilter !== "ALL"
                        ? "No Purchase Orders match your filters."
                        : "No Purchase Orders found for your supplier account."}
                    </td>
                  </tr>
                ) : (
                  pagedPOs.map((po) => {
                    const isSelectedRow = activePoId === po.id;
                    const isChecked = selectedIds.includes(po.id);
                    const meta = STAGE_META[po.stage];
                    const deliverPct =
                      po.totalOrderedQty > 0
                        ? Math.min(
                            100,
                            Math.round((po.totalDeliveredQty / po.totalOrderedQty) * 100)
                          )
                        : 0;
                    const firstItem = po.items[0];

                    return (
                      <tr
                        key={po.id}
                        onClick={() => {
                          setActivePoId(po.id);
                          setMobileDrawerOpen(true);
                        }}
                        className={`transition-colors cursor-pointer ${
                          isSelectedRow
                            ? "bg-muted/60"
                            : "hover:bg-muted/30"
                        }`}
                      >
                        <td
                          className="pl-4 pr-2 py-3.5 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(po.id)}
                            aria-label={`Select PO ${po.poNumber}`}
                            className="rounded border-input accent-primary cursor-pointer"
                          />
                        </td>

                        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePoId(po.id);
                              setMobileDrawerOpen(true);
                            }}
                            className="font-mono font-semibold text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {po.poNumber}
                          </button>
                        </td>

                        <td className="px-3 py-3.5 align-middle text-muted-foreground whitespace-nowrap">
                          {formatDateShort(po.poDate)}
                        </td>

                        <td className="px-3 py-3.5 align-middle text-foreground max-w-[160px]">
                          <span className="line-clamp-2 leading-snug">{po.warehouseName}</span>
                        </td>

                        <td className="px-3 py-3.5 align-middle max-w-[200px]">
                          {firstItem ? (
                            <div className="space-y-0.5">
                              <p
                                className="font-medium text-foreground truncate"
                                title={firstItem.name}
                              >
                                {firstItem.name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatAccountingNumber(firstItem.qty, 0)}{" "}
                                {firstItem.unit || po.primaryUnit}
                                {po.items.length > 1 && (
                                  <span className="ml-1 text-blue-600 dark:text-blue-400 font-medium">
                                    (+{po.items.length - 1} more {po.items.length - 1 === 1 ? "item" : "items"})
                                  </span>
                                )}
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              {po.totalItems} {po.totalItems === 1 ? "item" : "items"}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 align-middle">
                          <div className="space-y-1.5 min-w-[140px]">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-foreground">
                                {formatAccountingNumber(po.totalDeliveredQty, 0)} /{" "}
                                {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit}
                              </span>
                              <span className="text-muted-foreground font-medium">
                                {deliverPct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  deliverPct >= 100
                                    ? "bg-emerald-500"
                                    : deliverPct > 0
                                    ? "bg-blue-500"
                                    : "bg-muted-foreground/25"
                                }`}
                                style={{ width: `${deliverPct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                        </td>

                        <td
                          className="pl-3 pr-4 py-3.5 align-middle text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {po.stage === "NEEDS_CONFIRMATION" ? (
                              <Link href={`/supplier/purchase-orders/${po.id}`}>
                                <Button size="sm" className="gap-1.5 text-xs cursor-pointer">
                                  <FilePenLine className="w-3.5 h-3.5" />
                                  Review &amp; Sign
                                </Button>
                              </Link>
                            ) : po.isDeliverable ? (
                              <Link href={`/supplier/deliveries/new?po=${po.id}`}>
                                <Button size="sm" className="gap-1.5 text-xs cursor-pointer">
                                  <Truck className="w-3.5 h-3.5" />
                                  Create Delivery
                                </Button>
                              </Link>
                            ) : (
                              <Link href={`/supplier/purchase-orders/${po.id}`}>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5 text-xs cursor-pointer"
                                >
                                  View Details
                                </Button>
                              </Link>
                            )}

                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Actions for ${po.poNumber}`}
                                    className="cursor-pointer"
                                  />
                                }
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem
                                  onClick={() => {
                                    setActivePoId(po.id);
                                    setMobileDrawerOpen(true);
                                  }}
                                >
                                  View Detail Panel
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    router.push(`/supplier/purchase-orders/${po.id}`)
                                  }
                                >
                                  Open PO Page
                                </DropdownMenuItem>
                                {po.isDeliverable && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() =>
                                        router.push(`/supplier/deliveries/new?po=${po.id}`)
                                      }
                                    >
                                      Create Delivery
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer: Bulk Action Bar & Pagination */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {selectedPOs.length > 0 ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground px-2.5 py-1 rounded-lg bg-muted border border-border">
                  {selectedPOs.length} {selectedPOs.length === 1 ? "PO" : "POs"} selected
                </span>

                {firstSelectedForSign && (
                  <Link href={`/supplier/purchase-orders/${firstSelectedForSign.id}`}>
                    <Button size="sm" className="gap-1.5 text-xs cursor-pointer">
                      <FilePenLine className="w-3.5 h-3.5" />
                      Review &amp; Sign
                    </Button>
                  </Link>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                  className="gap-1.5 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export POs
                </Button>

                {firstSelectedDeliverable && (
                  <Link href={`/supplier/deliveries/new?po=${firstSelectedDeliverable.id}`}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Create Delivery
                    </Button>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 cursor-pointer"
                >
                  Clear selection
                </button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">
                Showing {filteredPOs.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{" "}
                {Math.min(safePage * pageSize, filteredPOs.length)} of {filteredPOs.length}{" "}
                {filteredPOs.length === 1 ? "PO" : "POs"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Show</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-input bg-background text-xs font-medium text-foreground cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="px-2 font-medium text-foreground whitespace-nowrap">
                {safePage} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Right-Side Detail Panel (Desktop Sticky Card >= xl) */}
      {activePo && (
        <aside className="hidden xl:flex flex-col w-[360px] shrink-0 sticky top-4 max-h-[calc(100svh-5.5rem)] bg-card text-card-foreground border border-border rounded-2xl shadow-xs overflow-hidden">
          {renderDetailPanelContent(activePo)}
        </aside>
      )}

      {/* Slide-Over Drawer for Tablet/Mobile (< xl) */}
      {activePo && mobileDrawerOpen && (
        <div
          className="xl:hidden fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-card text-card-foreground border-l border-border shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {renderDetailPanelContent(activePo)}
          </div>
        </div>
      )}
    </div>
  );
}
