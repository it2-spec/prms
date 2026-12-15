"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FilePenLine,
  FileText,
  History,
  Info,
  Package,
  QrCode,
  Search,
  Truck,
  Warehouse,
  Weight,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import SupplierSignPoModal from "@/components/supplier/SupplierSignPoModal";
import { formatAccountingNumber } from "@/lib/format";

export type SupplierPOStage =
  | "NEEDS_CONFIRMATION"
  | "READY_TO_SHIP"
  | "IN_DELIVERY"
  | "COMPLETED"
  | "CANCELLED";

export type SupplierPoDetailData = {
  id: string;
  poNumber: string;
  poDate: string;
  expectedDelivery: string | null;
  status: string;
  stage: SupplierPOStage;
  isDeliverable: boolean;
  warehouseName: string;
  department: string | null;
  purposeProject: string | null;
  notes: string | null;
  createdByName: string | null;
  supplierName: string;
  defaultSignerName: string;
  defaultStampImage: string | null;
  supplierAcceptedAt: string | null;
  supplierAcceptedByName: string | null;
  supplierAcceptedSignature: string | null;
  supplierAcceptedStamp: string | null;
  totalItems: number;
  totalOrderedQty: number;
  totalDeliveredQty: number;
  totalReceivedQty: number;
  totalOutstanding: number;
  primaryUnit: string;
  items: Array<{
    id: string;
    code: string;
    name: string;
    spec: string;
    unit: string;
    qty: number;
    deliveredQty: number;
    receivedQty: number;
  }>;
  deliveries: Array<{
    id: string;
    deliveryNumber: string;
    suratJalan: string;
    shipDate: string;
    status: string;
    items: Array<{
      id: string;
      code: string;
      name: string;
      qty: number;
      unit: string;
    }>;
    receivingsCount: number;
  }>;
  receivings: Array<{
    id: string;
    receivingNumber: string;
    receivedAt: string;
    status: string;
    warehouseName: string;
    itemsCount: number;
    totalQty: number;
  }>;
};

type DetailTab = "ITEMS" | "DELIVERY" | "DOCUMENTS" | "HISTORY";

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

export default function SupplierPoDetailClient({ po }: { po: SupplierPoDetailData }) {
  const [activeTab, setActiveTab] = useState<DetailTab>("ITEMS");
  const [itemSearch, setItemSearch] = useState("");

  const meta = STAGE_META[po.stage];
  const deliverPct =
    po.totalOrderedQty > 0
      ? Math.min(100, Math.round((po.totalDeliveredQty / po.totalOrderedQty) * 100))
      : 0;

  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return po.items;
    return po.items.filter(
      (it) =>
        it.code.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.spec.toLowerCase().includes(q)
    );
  }, [po.items, itemSearch]);

  const latestDeliveryDate = po.deliveries[0]?.shipDate ?? null;

  const timelineSteps = [
    {
      title: "Needs Confirmation",
      desc: po.supplierAcceptedAt
        ? `Confirmed by ${po.supplierAcceptedByName || po.supplierName}`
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
      date: po.stage === "COMPLETED" ? po.receivings[0]?.receivedAt || latestDeliveryDate : null,
      done: po.stage === "COMPLETED",
      current: po.stage === "COMPLETED",
    },
  ];

  const historyEvents = useMemo(() => {
    const events: Array<{
      id: string;
      title: string;
      detail: string;
      time: string;
      tone: "blue" | "emerald" | "amber" | "rose";
    }> = [];

    events.push({
      id: "po-created",
      title: "Purchase Order Issued",
      detail: `${po.poNumber} by ${po.createdByName || "Purchasing"} (${po.totalItems} ${po.totalItems === 1 ? "item" : "items"}, ${formatAccountingNumber(po.totalOrderedQty, 0)} ${po.primaryUnit})`,
      time: po.poDate,
      tone: "blue",
    });

    if (po.supplierAcceptedAt) {
      events.push({
        id: "po-signed",
        title: "PO Confirmed & Signed by Supplier",
        detail: `Signed by ${po.supplierAcceptedByName || po.supplierName}`,
        time: po.supplierAcceptedAt,
        tone: "emerald",
      });
    }

    for (const del of po.deliveries) {
      events.push({
        id: `del-${del.id}`,
        title: `Delivery Created (${del.deliveryNumber})`,
        detail: `Delivery Note: ${del.suratJalan} · ${del.items.length} ${del.items.length === 1 ? "item" : "items"}`,
        time: del.shipDate,
        tone: "amber",
      });
    }

    for (const rec of po.receivings) {
      events.push({
        id: `rec-${rec.id}`,
        title: `Received at Warehouse (${rec.receivingNumber})`,
        detail: `${rec.warehouseName} · ${formatAccountingNumber(rec.totalQty, 0)} ${po.primaryUnit}`,
        time: rec.receivedAt,
        tone: "emerald",
      });
    }

    if (po.status === "CANCELLED") {
      events.push({
        id: "po-cancelled",
        title: "Purchase Order Cancelled",
        detail: po.notes || "Cancelled by Purchasing",
        time: po.poDate,
        tone: "rose",
      });
    }

    return events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  }, [po]);

  const docsCount = (po.supplierAcceptedAt ? 1 : 0) + po.deliveries.length;

  return (
    <div className="space-y-4">
      {/* Back link */}
      <div>
        <Link
          href="/supplier/purchase-orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to PO List</span>
        </Link>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Main Column */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Hero Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="size-11 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Purchase Order</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl sm:text-2xl font-bold font-mono text-foreground tracking-tight break-all">
                    {po.poNumber}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.label}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Issued: {formatDateTimeShort(po.poDate)}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={`/purchasing/purchase-orders/${po.id}/print?auto=true`}
                target="_blank"
              >
                <Button
                  type="button"
                  variant="outline"
                  title="Open print preview / save PO as PDF"
                  className="h-9 px-3.5 gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PO</span>
                </Button>
              </Link>

              {po.status === "CANCELLED" ? null : !po.supplierAcceptedAt ? (
                <SupplierSignPoModal
                  poId={po.id}
                  poNumber={po.poNumber}
                  defaultSignerName={po.defaultSignerName}
                  defaultStampImage={po.defaultStampImage}
                  triggerLabel="Review & Sign"
                  triggerClassName="h-9 px-3.5 gap-1.5 text-xs font-semibold cursor-pointer"
                />
              ) : po.isDeliverable ? (
                <Link href={`/supplier/deliveries/new?po=${po.id}`}>
                  <Button className="h-9 px-3.5 gap-1.5 text-xs font-semibold cursor-pointer">
                    <Truck className="w-4 h-4" />
                    <span>Create Delivery</span>
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>

          {/* Cancelled Banner */}
          {po.status === "CANCELLED" && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3 text-xs">
              <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  Purchase Order Cancelled
                </p>
                <p className="text-muted-foreground">
                  This PO has been cancelled by Purchasing. Please do not process any shipments for it.
                </p>
              </div>
            </div>
          )}

          {/* 5-Column Metadata Strip Card */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 shadow-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <Warehouse className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Destination Warehouse</p>
                <p className="text-xs font-bold text-foreground mt-0.5 leading-snug">
                  {po.warehouseName}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">PO Date</p>
                <p className="text-xs font-bold text-foreground mt-0.5">
                  {formatDateShort(po.poDate)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Required Date</p>
                <p className="text-xs font-bold text-foreground mt-0.5">
                  {formatDateShort(po.expectedDelivery)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Total Items</p>
                <p className="text-xs font-bold text-foreground mt-0.5">
                  {po.totalItems} {po.totalItems === 1 ? "item" : "items"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 min-w-0">
              <div className="size-8 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <Weight className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Total Qty</p>
                <p className="text-xs font-bold text-foreground mt-0.5">
                  {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit}
                </p>
              </div>
            </div>
          </div>

          {/* Underline Tabs */}
          <div className="border-b border-border overflow-x-auto">
            <div className="flex items-center gap-6 min-w-max">
              {[
                { key: "ITEMS" as const, label: `Items (${po.items.length})` },
                { key: "DELIVERY" as const, label: `Deliveries (${po.deliveries.length})` },
                { key: "DOCUMENTS" as const, label: `Documents (${docsCount})` },
                { key: "HISTORY" as const, label: "History" },
              ].map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`pb-2.5 text-xs border-b-2 transition cursor-pointer ${
                      active
                        ? "border-foreground text-foreground font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content Card */}
          {activeTab === "ITEMS" && (
            <div className="bg-card text-card-foreground border border-border rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-foreground">Item List</h2>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Search items (code, name, or spec)..."
                    className="pl-8 h-8 text-xs bg-background"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">No.</th>
                      <th className="px-3 py-3 whitespace-nowrap">Item Code</th>
                      <th className="px-3 py-3 whitespace-nowrap">Item Name</th>
                      <th className="px-3 py-3 whitespace-nowrap">Specification</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Unit</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Qty</th>
                      <th className="px-4 py-3 min-w-[175px] whitespace-nowrap">
                        Delivery Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                          No items match your search.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((it, idx) => {
                        const pct =
                          it.qty > 0
                            ? Math.min(100, Math.round((it.deliveredQty / it.qty) * 100))
                            : 0;
                        return (
                          <tr key={it.id} className="hover:bg-muted/25 transition-colors">
                            <td className="px-4 py-3.5 text-center text-muted-foreground font-mono">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-3.5 font-mono font-semibold text-foreground whitespace-nowrap">
                              {it.code}
                            </td>
                            <td className="px-3 py-3.5 font-medium text-foreground">
                              {it.name}
                            </td>
                            <td className="px-3 py-3.5 text-muted-foreground max-w-[180px] truncate" title={it.spec}>
                              {it.spec}
                            </td>
                            <td className="px-3 py-3.5 text-center text-muted-foreground">
                              {it.unit}
                            </td>
                            <td className="px-3 py-3.5 text-right font-semibold text-foreground whitespace-nowrap">
                              {formatAccountingNumber(it.qty, 0)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold text-foreground">
                                    {formatAccountingNumber(it.deliveredQty, 0)} /{" "}
                                    {formatAccountingNumber(it.qty, 0)} {it.unit}
                                  </span>
                                  <span className="text-muted-foreground font-medium">
                                    ({pct}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      pct >= 100
                                        ? "bg-emerald-500"
                                        : pct > 0
                                        ? "bg-blue-500"
                                        : "bg-muted-foreground/25"
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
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
          )}

          {activeTab === "DELIVERY" && (
            <div className="bg-card text-card-foreground border border-border rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 border-b border-border flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Delivery List
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    History of delivery notes created for this PO
                  </p>
                </div>
                {po.isDeliverable && (
                  <Link href={`/supplier/deliveries/new?po=${po.id}`}>
                    <Button size="sm" className="gap-1.5 text-xs cursor-pointer">
                      <Truck className="w-3.5 h-3.5" />
                      Create Delivery
                    </Button>
                  </Link>
                )}
              </div>

              {po.deliveries.length === 0 ? (
                <div className="p-10 text-center text-xs text-muted-foreground space-y-2">
                  <Truck className="w-8 h-8 mx-auto opacity-40" />
                  <p>No deliveries have been created for this PO yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {po.deliveries.map((del) => (
                    <div key={del.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-foreground">
                            DN: {del.suratJalan}
                          </span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {del.deliveryNumber}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {del.status}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">
                            {formatDateShort(del.shipDate)}
                          </span>
                          <Link href={`/supplier/deliveries/${del.id}/qr`}>
                            <Button variant="outline" size="xs" className="gap-1 cursor-pointer">
                              <QrCode className="w-3 h-3" />
                              Delivery Note QR
                            </Button>
                          </Link>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {del.items.map((dd) => (
                          <span
                            key={dd.id}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/40 border border-border text-[11px]"
                          >
                            <span className="text-foreground font-medium">{dd.name}</span>
                            <span className="font-semibold text-muted-foreground">
                              {formatAccountingNumber(dd.qty, 0)} {dd.unit}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "DOCUMENTS" && (
            <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 space-y-4 shadow-xs text-xs">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-border bg-muted/30">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-background border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">
                      Official PO Document ({po.poNumber})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Print or save a PDF copy of the official Purchase Order
                    </p>
                  </div>
                </div>
                <Link
                  href={`/purchasing/purchase-orders/${po.id}/print?auto=true`}
                  target="_blank"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    title="Open print preview / save PO as PDF"
                    className="gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PO</span>
                  </Button>
                </Link>
              </div>

              {po.supplierAcceptedAt ? (
                <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Supplier Confirmation Signature</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Signed by{" "}
                      <strong className="text-foreground">
                        {po.supplierAcceptedByName || po.supplierName}
                      </strong>{" "}
                      on {formatDateTimeShort(po.supplierAcceptedAt)}
                    </p>
                  </div>
                  {po.supplierAcceptedSignature && (
                    <div className="relative bg-white rounded-xl border border-border px-3 py-1.5 w-36 h-16 flex items-center justify-center shrink-0 overflow-hidden">
                      {po.supplierAcceptedStamp && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={po.supplierAcceptedStamp}
                          alt="Supplier stamp"
                          className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 object-contain opacity-80 mix-blend-multiply"
                        />
                      )}
                      <img
                        src={po.supplierAcceptedSignature}
                        alt="Supplier signature"
                        className="relative z-10 max-h-full max-w-full object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-foreground">
                      Awaiting Supplier Signature
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Click Review &amp; Sign to confirm acceptance of this Purchase Order.
                    </p>
                  </div>
                  {po.status !== "CANCELLED" && (
                    <SupplierSignPoModal
                      poId={po.id}
                      poNumber={po.poNumber}
                      defaultSignerName={po.defaultSignerName}
                      defaultStampImage={po.defaultStampImage}
                      triggerLabel="Review & Sign"
                      triggerClassName="h-8 px-3 gap-1.5 text-xs font-semibold cursor-pointer"
                    />
                  )}
                </div>
              )}

              {po.deliveries.length > 0 && (
                <div className="space-y-2">
                  <p className="font-semibold text-foreground">Delivery Note QR Documents</p>
                  <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                    {po.deliveries.map((del) => (
                      <div
                        key={del.id}
                        className="p-3 bg-card flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-mono font-semibold text-foreground">
                            DN: {del.suratJalan} ({del.deliveryNumber})
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Ship Date: {formatDateShort(del.shipDate)}
                          </p>
                        </div>
                        <Link href={`/supplier/deliveries/${del.id}/qr`}>
                          <Button variant="outline" size="xs" className="gap-1 cursor-pointer">
                            <QrCode className="w-3 h-3" />
                            View QR
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "HISTORY" && (
            <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 space-y-4 shadow-xs text-xs">
              <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                <History className="w-4 h-4 text-muted-foreground" />
                <span>PO Activity History</span>
              </div>

              <div className="space-y-3 pl-1">
                {historyEvents.map((ev, idx) => (
                  <div key={ev.id} className="relative flex items-start gap-3">
                    {idx < historyEvents.length - 1 && (
                      <span
                        aria-hidden
                        className="absolute left-[7px] top-4 w-px h-[calc(100%+6px)] bg-border"
                      />
                    )}
                    <span
                      className={`mt-1 size-3.5 rounded-full border shrink-0 ${
                        ev.tone === "emerald"
                          ? "bg-emerald-500/20 border-emerald-500"
                          : ev.tone === "amber"
                          ? "bg-amber-500/20 border-amber-500"
                          : ev.tone === "rose"
                          ? "bg-rose-500/20 border-rose-500"
                          : "bg-blue-500/20 border-blue-500"
                      }`}
                    />
                    <div className="min-w-0 flex-1 pb-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-foreground">{ev.title}</p>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTimeShort(ev.time)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{ev.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="xl:col-span-4 space-y-4">
          {/* Card 1: Delivery Status */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 space-y-3.5 shadow-xs">
            <h2 className="text-sm font-bold text-foreground">Delivery Status</h2>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold text-foreground">
                  {formatAccountingNumber(po.totalDeliveredQty, 0)} /{" "}
                  {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit}
                </span>
                <span className="text-sm font-semibold text-foreground">{deliverPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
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

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-border bg-muted/30 p-2.5 flex items-center gap-2">
                <Package className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground leading-tight">{po.totalItems}</p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {po.totalItems === 1 ? "Item" : "Items"}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-2.5 flex items-center gap-2">
                <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground leading-tight">
                    {formatAccountingNumber(po.totalOrderedQty, 0)} {po.primaryUnit}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">Total Qty</p>
                </div>
              </div>
              <div className="rounded-xl border border-border bg-muted/30 p-2.5 flex items-center gap-2">
                <Truck className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground leading-tight">
                    {formatAccountingNumber(po.totalDeliveredQty, 0)} {po.primaryUnit}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">Delivered</p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: PO Process Timeline */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 space-y-3.5 shadow-xs text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <ClipboardCheck className="w-4 h-4 text-muted-foreground" />
              <span>PO Process Timeline</span>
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

          {/* Card 3: Additional Information */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-4 space-y-3 shadow-xs text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Info className="w-4 h-4 text-muted-foreground" />
              <span>Additional Information</span>
            </div>

            <div className="grid grid-cols-[115px_1fr] gap-y-2 items-start">
              <span className="text-muted-foreground">PO No. (SRI)</span>
              <span className="font-mono font-semibold text-foreground break-all">
                {po.poNumber}
              </span>

              <span className="text-muted-foreground">Department</span>
              <span className="font-medium text-foreground">
                {po.department || "Purchasing"}
              </span>

              <span className="text-muted-foreground">Purchasing PIC</span>
              <span className="font-medium text-foreground">{po.createdByName || "-"}</span>

              <span className="text-muted-foreground">Purpose / Project</span>
              <span className="text-foreground break-words">{po.purposeProject || "-"}</span>

              <span className="text-muted-foreground">Notes</span>
              <span className="text-foreground break-words">{po.notes || "-"}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
