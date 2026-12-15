"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  MoreHorizontal,
  Package,
  Plus,
  QrCode,
  Search,
  Tag,
  Truck,
  Warehouse,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatAccountingNumber } from "@/lib/format";
import { cancelDelivery } from "./deliveryAction";

export type DeliveryListItem = {
  id: string;
  deliveryNumber: string;
  suratJalan: string;
  shipDate: string;
  status: string;
  createdAt: string;
  poId: string;
  poNumber: string;
  warehouseName: string;
  notes: string | null;
  itemCount: number;
  totalQty: number;
  primaryUnit: string;
  arrivedAt: string | null;
  receivingsCount: number;
  receivings: Array<{
    id: string;
    receivingNumber: string;
    receivedAt: string;
    status: string;
  }>;
  items: Array<{
    name: string;
    code: string;
    qty: number;
    unit: string | null;
    packageUnit: string | null;
    packageSize: number | null;
  }>;
};

type DeliveryStatusFilter = "ALL" | "CREATED" | "SENT" | "ARRIVED" | "CANCELLED";
type PeriodFilter = "ALL" | "TODAY" | "7D" | "30D" | "THIS_MONTH";

const STATUS_META: Record<
  string,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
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

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  ALL: "Period",
  TODAY: "Today",
  "7D": "Last 7 Days",
  "30D": "Last 30 Days",
  THIS_MONTH: "This Month",
};

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${datePart}, ${timePart}`;
}

function summarizeDeliveryQty(d: DeliveryListItem): string {
  if (!d.items.length) {
    return `${formatAccountingNumber(d.totalQty, 0)} ${d.primaryUnit}`;
  }
  const units = new Set(d.items.map((it) => it.unit || d.primaryUnit));
  if (units.size === 1) {
    const unit = Array.from(units)[0];
    return `${formatAccountingNumber(d.totalQty, 0)} ${unit}`;
  }
  return `${formatAccountingNumber(d.totalQty, 0)} units`;
}

export default function SupplierDeliveriesClient({
  deliveries,
}: {
  deliveries: DeliveryListItem[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DeliveryStatusFilter>("ALL");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("ALL");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [detailTarget, setDetailTarget] = useState<DeliveryListItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<DeliveryListItem | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const counts = useMemo(() => {
    let created = 0;
    let sent = 0;
    let arrived = 0;
    let cancelled = 0;
    for (const d of deliveries) {
      if (d.status === "CREATED") created++;
      else if (d.status === "SENT") sent++;
      else if (d.status === "ARRIVED") arrived++;
      else if (d.status === "CANCELLED") cancelled++;
    }
    return {
      all: deliveries.length,
      created,
      sent,
      arrived,
      cancelled,
    };
  }, [deliveries]);

  const filteredDeliveries = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const q = search.trim().toLowerCase();

    const list = deliveries.filter((d) => {
      if (statusFilter !== "ALL" && d.status !== statusFilter) {
        return false;
      }

      if (periodFilter !== "ALL") {
        const ship = new Date(d.shipDate);
        if (!isNaN(ship.getTime())) {
          if (periodFilter === "TODAY" && ship < startOfToday) return false;
          if (periodFilter === "7D") {
            const cutoff = new Date(startOfToday);
            cutoff.setDate(cutoff.getDate() - 7);
            if (ship < cutoff) return false;
          }
          if (periodFilter === "30D") {
            const cutoff = new Date(startOfToday);
            cutoff.setDate(cutoff.getDate() - 30);
            if (ship < cutoff) return false;
          }
          if (
            periodFilter === "THIS_MONTH" &&
            (ship.getMonth() !== now.getMonth() || ship.getFullYear() !== now.getFullYear())
          ) {
            return false;
          }
        }
      }

      if (!q) return true;
      const matchItems = d.items.some(
        (it) => it.name.toLowerCase().includes(q) || it.code.toLowerCase().includes(q)
      );
      return (
        d.deliveryNumber.toLowerCase().includes(q) ||
        d.suratJalan.toLowerCase().includes(q) ||
        d.poNumber.toLowerCase().includes(q) ||
        d.warehouseName.toLowerCase().includes(q) ||
        matchItems
      );
    });

    return [...list].sort((a, b) => {
      const cmp = a.deliveryNumber.localeCompare(b.deliveryNumber);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [deliveries, statusFilter, periodFilter, search, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredDeliveries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedDeliveries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDeliveries.slice(start, start + pageSize);
  }, [filteredDeliveries, safePage, pageSize]);

  const startIdx = filteredDeliveries.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, filteredDeliveries.length);

  function selectStatus(next: DeliveryStatusFilter) {
    setStatusFilter(next);
    setPage(1);
  }

  function handleExportCsv() {
    const headers = [
      "Delivery No.",
      "PO No.",
      "Delivery Note",
      "Ship Date",
      "Destination Warehouse",
      "Total Items",
      "Total Qty",
      "Status",
    ];
    const rows = filteredDeliveries.map((d) => [
      d.deliveryNumber,
      d.poNumber,
      d.suratJalan,
      formatDateShort(d.shipDate),
      d.warehouseName,
      String(d.itemCount),
      summarizeDeliveryQty(d),
      STATUS_META[d.status]?.label || d.status,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const today = new Date().toISOString().slice(0, 10);
    link.download = `deliveries-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelError(null);

    startTransition(async () => {
      const res = await cancelDelivery(cancelTarget.id);
      if (res?.error) {
        setCancelError(res.error);
      } else {
        setCancelTarget(null);
        setDetailTarget(null);
        router.refresh();
      }
    });
  }

  const tabs: Array<{ key: DeliveryStatusFilter; label: string; count: number }> = [
    { key: "ALL", label: "All", count: counts.all },
    { key: "CREATED", label: "Pending Shipment", count: counts.created },
    { key: "SENT", label: "In Transit", count: counts.sent },
    { key: "ARRIVED", label: "Arrived", count: counts.arrived },
    ...(counts.cancelled > 0
      ? [{ key: "CANCELLED" as const, label: "Cancelled", count: counts.cancelled }]
      : []),
  ];

  const kpiCards: Array<{
    key: DeliveryStatusFilter;
    title: string;
    count: number;
    subtitle: string;
    icon: typeof Truck;
    cardClass: string;
    iconWrapClass: string;
  }> = [
    {
      key: "ALL",
      title: "Total Deliveries",
      count: counts.all,
      subtitle: "All shipments",
      icon: Truck,
      cardClass: "bg-card border-border hover:border-primary/40",
      iconWrapClass: "bg-muted text-muted-foreground border-border",
    },
    {
      key: "CREATED",
      title: "Pending Shipment",
      count: counts.created,
      subtitle: "Newly created deliveries",
      icon: Package,
      cardClass:
        "bg-amber-500/[0.06] dark:bg-amber-500/10 border-amber-500/20 hover:border-amber-500/45",
      iconWrapClass:
        "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25",
    },
    {
      key: "SENT",
      title: "In Transit",
      count: counts.sent,
      subtitle: "Shipments on the way",
      icon: Truck,
      cardClass:
        "bg-blue-500/[0.06] dark:bg-blue-500/10 border-blue-500/20 hover:border-blue-500/45",
      iconWrapClass:
        "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25",
    },
    {
      key: "ARRIVED",
      title: "Arrived",
      count: counts.arrived,
      subtitle: "Delivered to destination",
      icon: CheckCircle2,
      cardClass:
        "bg-emerald-500/[0.06] dark:bg-emerald-500/10 border-emerald-500/20 hover:border-emerald-500/45",
      iconWrapClass:
        "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
            <Truck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
              Deliveries
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Manage and track all of your shipments.
            </p>
          </div>
        </div>

        <Link href="/supplier/deliveries/new" className="shrink-0">
          <Button className="h-9 px-4 gap-1.5 text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Create Delivery</span>
          </Button>
        </Link>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isActive = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => selectStatus(card.key)}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer flex items-start gap-3 ${
                card.cardClass
              } ${isActive ? "ring-2 ring-primary/35 shadow-xs" : ""}`}
            >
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
            </button>
          );
        })}
      </div>

      {/* Underline Status Tabs */}
      <div className="border-b border-border overflow-x-auto">
        <div className="flex items-center gap-6 min-w-max">
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => selectStatus(tab.key)}
                className={`pb-2.5 text-xs border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-primary text-foreground font-semibold"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label} ({formatAccountingNumber(tab.count, 0)})
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search delivery no., PO, delivery note, or item name..."
            className="pl-9 h-9 text-xs bg-card"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Filter */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs font-medium">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>{PERIOD_LABELS[periodFilter]}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-44">
              {(
                [
                  { key: "ALL" as const, label: "All Periods" },
                  { key: "TODAY" as const, label: "Today" },
                  { key: "7D" as const, label: "Last 7 Days" },
                  { key: "30D" as const, label: "Last 30 Days" },
                  { key: "THIS_MONTH" as const, label: "This Month" },
                ] as const
              ).map((opt) => (
                <DropdownMenuItem
                  key={opt.key}
                  onClick={() => {
                    setPeriodFilter(opt.key);
                    setPage(1);
                  }}
                  className="justify-between text-xs"
                >
                  <span>{opt.label}</span>
                  {periodFilter === opt.key && <Check className="w-3.5 h-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Status Filter */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs font-medium">
                  <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>
                    {statusFilter === "ALL"
                      ? "Status"
                      : STATUS_META[statusFilter]?.label || "Status"}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-48">
              {(
                [
                  { key: "ALL" as const, label: "All Statuses" },
                  { key: "CREATED" as const, label: "Pending Shipment" },
                  { key: "SENT" as const, label: "In Transit" },
                  { key: "ARRIVED" as const, label: "Arrived" },
                  { key: "CANCELLED" as const, label: "Cancelled" },
                ] as const
              ).map((opt) => (
                <DropdownMenuItem
                  key={opt.key}
                  onClick={() => selectStatus(opt.key)}
                  className="justify-between text-xs"
                >
                  <span>{opt.label}</span>
                  {statusFilter === opt.key && <Check className="w-3.5 h-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Export CSV */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filteredDeliveries.length === 0}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground">
              <tr>
                <th className="pl-5 pr-3 py-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSortDir((prev) => (prev === "desc" ? "asc" : "desc"))}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                  >
                    <span>Delivery No.</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-3 whitespace-nowrap">PO</th>
                <th className="px-3 py-3 whitespace-nowrap">Delivery Note</th>
                <th className="px-3 py-3 whitespace-nowrap">Ship Date</th>
                <th className="px-3 py-3 whitespace-nowrap">Items &amp; Qty</th>
                <th className="px-3 py-3 whitespace-nowrap">Status</th>
                <th className="pr-5 pl-3 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-muted-foreground">
                    {search || statusFilter !== "ALL" || periodFilter !== "ALL"
                      ? "No deliveries match your search filters."
                      : 'No deliveries yet. Click "Create Delivery" to create a new delivery note.'}
                  </td>
                </tr>
              ) : (
                paginatedDeliveries.map((d) => {
                  const isCancelled = d.status === "CANCELLED";
                  const canCancel = d.status === "CREATED" && d.receivingsCount === 0;
                  const meta = STATUS_META[d.status] || {
                    label: d.status,
                    badgeClass: "bg-muted text-muted-foreground border-border",
                    dotClass: "bg-muted-foreground",
                  };

                  return (
                    <tr
                      key={d.id}
                      onClick={() => setDetailTarget(d)}
                      className={`transition-colors cursor-pointer ${
                        detailTarget?.id === d.id
                          ? "bg-primary/5"
                          : isCancelled
                            ? "bg-muted/20 opacity-75 hover:bg-muted/30"
                            : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="pl-5 pr-3 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailTarget(d);
                          }}
                          className="font-mono font-bold text-primary hover:underline cursor-pointer"
                        >
                          {d.deliveryNumber}
                        </button>
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span className="font-mono font-semibold text-foreground">
                          {d.poNumber}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap font-mono font-medium text-foreground">
                        {d.suratJalan}
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                        {formatDateShort(d.shipDate)}
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <p className="font-bold text-foreground tabular-nums">
                          {d.itemCount} {d.itemCount === 1 ? "item" : "items"}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {summarizeDeliveryQty(d)}
                        </p>
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            {d.status === "ARRIVED" ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            ) : (
                              <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
                            )}
                            <span>{meta.label}</span>
                          </span>
                          {d.status === "ARRIVED" && d.arrivedAt ? (
                            <p className="text-[11px] text-muted-foreground">
                              Arrived on {formatDateTimeShort(d.arrivedAt)}
                            </p>
                          ) : (
                            <p className="text-[11px] text-muted-foreground">
                              Created {formatDateTimeShort(d.createdAt)}
                            </p>
                          )}
                        </div>
                      </td>

                      <td
                        className="pr-5 pl-3 py-3.5 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isCancelled ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled
                              className="h-8 gap-1.5 text-xs opacity-50"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>QR Disabled</span>
                            </Button>
                          ) : (
                            <Link href={`/supplier/deliveries/${d.id}/qr`}>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>View QR</span>
                              </Button>
                            </Link>
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailTarget(d)}
                            className="h-8 gap-1.5 text-xs font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </Button>

                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Actions for ${d.deliveryNumber}`}
                                  className="cursor-pointer"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              }
                            />
                            <DropdownMenuContent align="end" className="w-48">
                              {!isCancelled && (
                                <DropdownMenuItem
                                  onClick={() => router.push(`/supplier/deliveries/${d.id}/qr`)}
                                  className="text-xs gap-2"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>View QR</span>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() => setDetailTarget(d)}
                                className="text-xs gap-2"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Details</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(`/supplier/purchase-orders/${d.poId}`)
                                }
                                className="text-xs gap-2"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Purchase Order</span>
                              </DropdownMenuItem>
                              {canCancel && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setCancelError(null);
                                      setCancelTarget(d);
                                    }}
                                    className="text-xs gap-2 text-rose-600 dark:text-rose-400 focus:text-rose-600 dark:focus:text-rose-400"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Cancel Delivery</span>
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

        {/* Pagination Footer */}
        <div className="border-t border-border px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div>
            {filteredDeliveries.length === 0 ? (
              <span>Showing 0 of 0 deliveries</span>
            ) : (
              <span>
                Showing {startIdx}
                {endIdx > startIdx ? `-${endIdx}` : ""} of{" "}
                {formatAccountingNumber(filteredDeliveries.length, 0)}{" "}
                {filteredDeliveries.length === 1 ? "delivery" : "deliveries"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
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

            <span className="h-7 min-w-7 px-2 rounded-md border border-primary/40 bg-primary/10 text-primary font-bold inline-flex items-center justify-center tabular-nums">
              {safePage}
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

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                    <span>{pageSize} / page</span>
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-36">
                {[10, 25, 50].map((size) => (
                  <DropdownMenuItem
                    key={size}
                    onClick={() => {
                      setPageSize(size);
                      setPage(1);
                    }}
                    className="justify-between text-xs"
                  >
                    <span>{size} / page</span>
                    {pageSize === size && <Check className="w-3.5 h-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Right Slide-Over Detail Sheet */}
      <Sheet
        open={Boolean(detailTarget)}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg p-0 flex flex-col">
          {detailTarget && (
            <>
              <SheetHeader className="border-b border-border px-5 py-4 space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap pr-8">
                  <SheetTitle className="font-mono text-lg font-bold">
                    {detailTarget.deliveryNumber}
                  </SheetTitle>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                      STATUS_META[detailTarget.status]?.badgeClass ||
                      "bg-muted text-muted-foreground border-border"
                    }`}
                  >
                    {detailTarget.status === "ARRIVED" ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <span
                        className={`size-1.5 rounded-full ${
                          STATUS_META[detailTarget.status]?.dotClass || "bg-muted-foreground"
                        }`}
                      />
                    )}
                    <span>{STATUS_META[detailTarget.status]?.label || detailTarget.status}</span>
                  </span>
                </div>
                <SheetDescription className="text-xs">
                  Delivery Note{" "}
                  <strong className="font-mono text-foreground">{detailTarget.suratJalan}</strong>{" "}
                  · Shipped {formatDateShort(detailTarget.shipDate)}
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
                {/* Metadata Grid */}
                <div className="rounded-xl border border-border bg-muted/20 p-4 grid grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Purchase Order</span>
                    </p>
                    <Link
                      href={`/supplier/purchase-orders/${detailTarget.poId}`}
                      className="font-mono font-bold text-primary hover:underline mt-0.5 inline-flex items-center gap-1 break-all"
                    >
                      <span>{detailTarget.poNumber}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </Link>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <Warehouse className="w-3.5 h-3.5 shrink-0" />
                      <span>Destination Warehouse</span>
                    </p>
                    <p className="font-semibold text-foreground mt-0.5">
                      {detailTarget.warehouseName}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">Delivery Note No.</p>
                    <p className="font-mono font-semibold text-foreground mt-0.5">
                      {detailTarget.suratJalan}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">Ship Date</p>
                    <p className="font-semibold text-foreground mt-0.5">
                      {formatDateShort(detailTarget.shipDate)}
                    </p>
                  </div>
                </div>

                {/* Items List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-primary" />
                      <span>Shipped Items ({detailTarget.itemCount})</span>
                    </h4>
                    <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                      Total: {summarizeDeliveryQty(detailTarget)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                    {detailTarget.items.map((it, idx) => {
                      const baseUnit = it.unit || detailTarget.primaryUnit || "Pcs";
                      const pkgSize = it.packageSize && it.packageSize > 1 ? it.packageSize : null;
                      const pkgCount = pkgSize ? Math.floor(it.qty / pkgSize) : null;
                      return (
                        <div
                          key={`${it.code}-${idx}`}
                          className="p-3 bg-card flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground leading-snug">
                              {it.name}
                            </p>
                            <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                              {it.code}
                              {pkgSize && it.packageUnit
                                ? ` · 1 ${it.packageUnit} = ${formatAccountingNumber(
                                    pkgSize,
                                    0
                                  )} ${baseUnit}`
                                : ""}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="font-bold text-foreground">
                              {formatAccountingNumber(it.qty, 0)} {baseUnit}
                            </p>
                            {pkgCount !== null && it.packageUnit && (
                              <p className="text-[11px] text-muted-foreground">
                                ({formatAccountingNumber(pkgCount, 0)} {it.packageUnit})
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Warehouse Receiving History */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Warehouse Receiving Status</span>
                  </h4>

                  {detailTarget.receivings.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center text-muted-foreground">
                      No warehouse receiving confirmation yet for this delivery note.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                      {detailTarget.receivings.map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 bg-card flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="font-mono font-semibold text-foreground">
                              {rec.receivingNumber}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Received on {formatDateTimeShort(rec.receivedAt)}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                            {rec.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <SheetFooter className="border-t border-border px-5 py-3.5 flex-row items-center justify-between gap-2 bg-muted/20">
                <div className="flex items-center gap-2">
                  {detailTarget.status === "CREATED" && detailTarget.receivingsCount === 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCancelError(null);
                        setCancelTarget(detailTarget);
                      }}
                      className="gap-1.5 text-xs text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link href={`/supplier/purchase-orders/${detailTarget.poId}`}>
                    <Button type="button" variant="outline" size="sm" className="text-xs gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>PO Details</span>
                    </Button>
                  </Link>
                  {detailTarget.status !== "CANCELLED" && (
                    <Link href={`/supplier/deliveries/${detailTarget.id}/qr`}>
                      <Button type="button" size="sm" className="text-xs gap-1.5 cursor-pointer">
                        <QrCode className="w-3.5 h-3.5" />
                        <span>View QR</span>
                      </Button>
                    </Link>
                  )}
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Cancel Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </AlertDialogMedia>
            <AlertDialogTitle>Cancel Delivery Note?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to cancel delivery note{" "}
              <strong className="text-foreground font-mono">{cancelTarget?.suratJalan}</strong> (
              <span className="font-mono">{cancelTarget?.deliveryNumber}</span>) for PO{" "}
              <strong className="text-foreground font-mono">{cancelTarget?.poNumber}</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            <strong>Note:</strong> Item quantities previously allocated to this delivery will be
            returned to the Purchase Order outstanding balance so a new delivery note can be created.
          </div>

          {cancelError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
              {cancelError}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Close</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmCancel}
              className="gap-1.5 cursor-pointer"
            >
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isPending ? "Cancelling..." : "Yes, Cancel Delivery"}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
