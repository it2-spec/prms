"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Factory,
  FileText,
  Home,
  Minus,
  Package,
  Plus,
  QrCode,
  ScanLine,
  Truck,
  Warehouse,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { formatAccountingNumber } from "@/lib/format";
import { createReceiving } from "./receivingAction";

type DeliveryDetailItem = {
  id: string;
  item: {
    id: string;
    name: string;
    code: string;
    unit: string | null;
    packageUnit: string | null;
    packageSize: number | null;
  };
  purchaseOrderDetail: {
    qty: number;
    receivedQty: number;
    unitPrice: number;
  };
  qty: number;
};

export type SerializedScanDelivery = {
  id: string;
  deliveryNumber: string;
  status: string;
  poNumber: string;
  supplierName: string;
  warehouseName: string | null;
  suratJalan: string;
  shipDate: string;
  isWrongWarehouse: boolean;
  userWarehouseName: string | null;
  hasPendingReceiving: boolean;
  details: DeliveryDetailItem[];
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

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "CREATED":
    case "ARRIVED":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "SENT":
      return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30";
    case "CANCELLED":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getRowUnits(d: DeliveryDetailItem) {
  const pkgSize = Number(d.item.packageSize ?? 1);
  const baseUnit = d.item.unit || "Pcs";
  const hasPackaging = Boolean(d.item.packageUnit && pkgSize > 1);
  const displayUnit = hasPackaging ? d.item.packageUnit! : baseUnit;
  return { pkgSize, baseUnit, hasPackaging, displayUnit };
}

export default function ReceivingForm({
  delivery,
  warehouseId,
}: {
  delivery: SerializedScanDelivery;
  warehouseId: string;
}) {
  const [qtys, setQtys] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    delivery.details.forEach((d) => {
      const pkgSize = Number(d.item.packageSize ?? 1);
      init[d.id] = pkgSize > 0 ? Math.floor(d.qty / pkgSize) : d.qty;
    });
    return init;
  });
  const [infoOpen, setInfoOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function setPkgQty(detailId: string, value: number, maxPkg: number) {
    const cleanValue = Number.isFinite(value) ? value : 0;
    const valInt = Math.floor(Math.max(0, cleanValue));
    setQtys((q) => ({ ...q, [detailId]: Math.min(valInt, maxPkg) }));
  }

  async function handleCopyDeliveryNumber() {
    try {
      await navigator.clipboard.writeText(delivery.deliveryNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard might be unavailable in insecure contexts
    }
  }

  const totalReceivedLabel = useMemo(() => {
    const unitTotals = new Map<string, number>();
    let totalBase = 0;
    const baseUnits = new Set<string>();

    for (const d of delivery.details) {
      const pkgQty = qtys[d.id] ?? 0;
      if (pkgQty <= 0) continue;
      const { pkgSize, baseUnit, displayUnit } = getRowUnits(d);
      unitTotals.set(displayUnit, (unitTotals.get(displayUnit) || 0) + pkgQty);
      totalBase += pkgQty * (pkgSize > 0 ? pkgSize : 1);
      baseUnits.add(baseUnit);
    }

    if (unitTotals.size === 0) return "0";
    if (unitTotals.size === 1) {
      const [[unit, sum]] = Array.from(unitTotals.entries());
      const formattedSum = formatAccountingNumber(sum, 0);
      const singleBase = baseUnits.size === 1 ? Array.from(baseUnits)[0] : null;
      if (singleBase && singleBase.toLowerCase() !== unit.toLowerCase()) {
        return `${formattedSum} ${unit} (${formatAccountingNumber(totalBase, 0)} ${singleBase})`;
      }
      return `${formattedSum} ${unit}`;
    }

    const totalPackages = Array.from(unitTotals.values()).reduce((a, b) => a + b, 0);
    return `${formatAccountingNumber(totalPackages, 0)} unit`;
  }, [delivery.details, qtys]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = delivery.details.map((d) => {
      const poDetail = d.purchaseOrderDetail;
      const pkgSize = Number(d.item.packageSize ?? 1);
      const pkgQty = qtys[d.id] ?? 0;
      const kgReceived = pkgQty * pkgSize;

      const outstandingKg = poDetail.qty - poDetail.receivedQty;
      const maxKgAllowed = Math.min(outstandingKg, d.qty);

      return {
        deliveryDetailId: d.id,
        itemId: d.item.id,
        qtyOrdered: poDetail.qty,
        qtyDelivered: d.qty,
        qtyReceived: Math.min(kgReceived, maxKgAllowed),
        receivedPackageQty: pkgQty,
      };
    });

    if (!payload.some((p) => p.qtyReceived > 0)) {
      setError("Enter a receiving quantity greater than 0 for at least one item.");
      setSubmitting(false);
      return;
    }

    const fd = new FormData();
    fd.set("details", JSON.stringify(payload));
    const res = await createReceiving(delivery.id, fd);
    if (res?.error) {
      setError(res.error);
      setSubmitting(false);
    } else if (res?.redirect) {
      window.location.href = res.redirect;
    }
  }

  return (
    <div className="space-y-4">
      {/* Mobile Custom Top Header (< md) */}
      <div className="md:hidden -mx-4 -mt-4 mb-2 px-4 h-14 border-b border-border bg-background/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/warehouse/scan"
            aria-label="Back to Scanner"
            className="size-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 -ml-1.5"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div className="size-9 rounded-xl bg-muted border border-border flex items-center justify-center text-foreground shrink-0">
            <ScanLine className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-foreground leading-tight truncate">
              Scan Incoming
            </h1>
            <p className="text-[11px] text-muted-foreground leading-tight truncate">
              Goods Receiving Verification
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <NotificationBell />
        </div>
      </div>

      {/* Card 1: Delivery Hero Card */}
      <section className="bg-card text-card-foreground border border-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-foreground">
                {delivery.deliveryNumber}
              </h2>
              <button
                type="button"
                onClick={handleCopyDeliveryNumber}
                title="Copy delivery number"
                aria-label="Copy delivery number"
                className="size-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Scan successful - verify physical goods (FR-05, FR-06)
            </p>
          </div>

          <div className="size-11 rounded-xl bg-muted/60 border border-border flex items-center justify-center text-foreground shrink-0">
            <QrCode className="w-6 h-6" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Home className="w-3.5 h-3.5 shrink-0" />
          <span>/</span>
          <Link href="/warehouse/scan" className="hover:text-foreground transition-colors">
            Scan QR
          </Link>
          <ChevronRight className="w-3 h-3 shrink-0" />
          <span className="font-semibold text-foreground">Result</span>
        </div>

        <div>
          <span
            className={`inline-flex items-center px-3 py-0.5 rounded-full border text-[11px] font-bold tracking-wide uppercase ${getStatusBadgeClass(
              delivery.status
            )}`}
          >
            {delivery.status}
          </span>
        </div>
      </section>

      {/* Card 2: Collapsible Informasi Pengiriman */}
      <section className="bg-card text-card-foreground border border-border rounded-2xl shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setInfoOpen((prev) => !prev)}
          aria-expanded={infoOpen}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-muted/30 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold text-foreground truncate">
              Delivery Information
            </span>
          </div>
          {infoOpen ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
          )}
        </button>

        {infoOpen && (
          <div className="border-t border-border p-4 sm:p-5 grid grid-cols-2 gap-x-4 gap-y-4 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Purchase Order</p>
                <p className="font-bold font-mono text-foreground mt-0.5 break-all">
                  {delivery.poNumber}
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Supplier</p>
              <p className="font-bold text-foreground mt-0.5 leading-snug">
                {delivery.supplierName}
              </p>
            </div>

            <div className="flex items-start gap-2.5 min-w-0">
              <Warehouse className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Destination Warehouse (Plant)</p>
                <div className="mt-1">
                  {delivery.warehouseName ? (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        delivery.isWrongWarehouse
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                          : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                      }`}
                    >
                      <Factory className="w-3 h-3 shrink-0" />
                      <span className="truncate">{delivery.warehouseName}</span>
                    </span>
                  ) : (
                    <span className="font-semibold text-foreground">-</span>
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Delivery Note</p>
              <p className="font-bold font-mono text-foreground mt-0.5 break-all">
                {delivery.suratJalan}
              </p>
            </div>

            <div className="flex items-start gap-2.5 min-w-0 col-span-2 sm:col-span-1">
              <Calendar className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Ship Date</p>
                <p className="font-bold text-foreground mt-0.5">
                  {formatDateShort(delivery.shipDate)}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Guard States or Verification Form */}
      {delivery.isWrongWarehouse ? (
        <section className="bg-card text-card-foreground border border-amber-500/30 rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <div className="mx-auto size-12 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">Warehouse / Plant Mismatch</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              This delivery is intended for{" "}
              <strong className="text-foreground">
                {delivery.warehouseName || "Another Plant"}
              </strong>
              . Your account is assigned to{" "}
              <strong className="text-foreground">
                {delivery.userWarehouseName || "a Different Plant"}
              </strong>
              . Verification can only be performed by staff at the designated destination warehouse.
            </p>
          </div>
          <div className="pt-2 flex flex-wrap justify-center gap-2">
            <Link href="/warehouse/scan">
              <Button type="button" variant="outline" size="sm">
                Back to Scanner
              </Button>
            </Link>
            <Link href="/warehouse">
              <Button type="button" size="sm">
                Warehouse Dashboard
              </Button>
            </Link>
          </div>
        </section>
      ) : delivery.status === "CANCELLED" ? (
        <section className="bg-card text-card-foreground border border-rose-500/30 rounded-2xl p-6 text-center space-y-3 shadow-xs">
          <div className="mx-auto size-12 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">Delivery Note Cancelled</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The shipment with delivery note{" "}
              <strong className="text-foreground">{delivery.suratJalan}</strong> has been cancelled
              by the supplier and cannot be received.
            </p>
          </div>
          <div className="pt-2">
            <Link href="/warehouse/scan">
              <Button type="button" variant="outline" size="sm">
                Back to Scanner
              </Button>
            </Link>
          </div>
        </section>
      ) : delivery.hasPendingReceiving ? (
        <section className="bg-card text-card-foreground border border-amber-500/30 rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              This delivery already has an unconfirmed receiving record. Please check the
              receiving history.
            </span>
          </div>
          <div>
            <Link href="/warehouse/receivings">
              <Button type="button" variant="outline" size="sm">
                View Receiving History
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <input type="hidden" name="warehouseId" value={warehouseId} />

          {/* Card 3: Verifikasi Fisik & Konfirmasi Receiving */}
          <section className="bg-card text-card-foreground border border-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="size-9 rounded-full bg-muted border border-border flex items-center justify-center text-foreground shrink-0 mt-0.5">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground leading-snug">
                  Physical Verification &amp; Receiving Confirmation
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Compare against physical goods. Edit qty if different (FR-05/06).
                </p>
              </div>
            </div>

            {/* Item Comparison & Qty Stepper List */}
            <div className="rounded-xl border border-border overflow-x-auto">
              <div className="min-w-[325px]">
              <div className="bg-muted/40 border-b border-border px-3 py-2.5 grid grid-cols-[minmax(95px,1.5fr)_auto_auto_auto] sm:grid-cols-[minmax(0,1.6fr)_95px_95px_124px] gap-2 items-center text-[10px] sm:text-[11px] font-semibold text-muted-foreground">
                <div>Item &amp; Conversion</div>
                <div className="text-left leading-tight">
                  Shipped
                  <span className="block font-normal opacity-80">(Delivery Note)</span>
                </div>
                <div className="text-left leading-tight text-amber-600 dark:text-amber-400">
                  Outstanding
                  <span className="block">PO</span>
                </div>
                <div className="text-center leading-tight">
                  Quantity
                  <span className="block">Received</span>
                </div>
              </div>

              <div className="divide-y divide-border">
                {delivery.details.map((d) => {
                  const { pkgSize, baseUnit, hasPackaging, displayUnit } = getRowUnits(d);
                  const safePkgSize = pkgSize > 0 ? pkgSize : 1;
                  const deliveredDisplayQty = Math.floor(d.qty / safePkgSize);
                  const outstandingBase = Math.max(
                    0,
                    d.purchaseOrderDetail.qty - d.purchaseOrderDetail.receivedQty
                  );
                  const outstandingDisplayQty = Math.floor(outstandingBase / safePkgSize);
                  const maxAllowedBase = Math.min(outstandingBase, d.qty);
                  const maxPkg = Math.floor(maxAllowedBase / safePkgSize);
                  const currentPkg = qtys[d.id] ?? 0;

                  return (
                    <div
                      key={d.id}
                      className="px-3 py-3 grid grid-cols-[minmax(95px,1.5fr)_auto_auto_auto] sm:grid-cols-[minmax(0,1.6fr)_95px_95px_124px] gap-2 items-center text-xs"
                    >
                      {/* Col 1: Item & Konversi */}
                      <div className="min-w-0 pr-1">
                        <p className="font-bold text-foreground leading-snug break-words">
                          {d.item.name}
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-muted-foreground font-mono mt-0.5 break-all">
                          {d.item.code}
                          {hasPackaging
                            ? ` · 1 ${d.item.packageUnit} = ${formatAccountingNumber(
                                safePkgSize,
                                0
                              )} ${baseUnit}`
                            : ""}
                        </p>
                      </div>

                      {/* Col 2: Dikirim */}
                      <div className="whitespace-nowrap font-medium text-muted-foreground tabular-nums">
                        {formatAccountingNumber(deliveredDisplayQty, 0)} {displayUnit}
                      </div>

                      {/* Col 3: Outstanding PO */}
                      <div className="whitespace-nowrap font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {formatAccountingNumber(outstandingDisplayQty, 0)} {displayUnit}
                      </div>

                      {/* Col 4: Stepper - qty + */}
                      <div className="flex justify-end">
                        <div className="inline-flex items-center rounded-lg border border-border bg-background overflow-hidden h-9">
                          <button
                            type="button"
                            aria-label={`Decrease qty for ${d.item.name}`}
                            disabled={currentPkg <= 0}
                            onClick={() => setPkgQty(d.id, currentPkg - 1, maxPkg)}
                            className="w-7 sm:w-8 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-35 transition-colors cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            step={1}
                            min={0}
                            max={maxPkg}
                            aria-label={`Quantity received for ${d.item.name}`}
                            value={currentPkg}
                            onChange={(e) => setPkgQty(d.id, Number(e.target.value), maxPkg)}
                            className="w-9 sm:w-11 h-full text-center text-xs font-bold bg-transparent text-foreground border-x border-border focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            aria-label={`Increase qty for ${d.item.name}`}
                            disabled={currentPkg >= maxPkg}
                            onClick={() => setPkgQty(d.id, currentPkg + 1, maxPkg)}
                            className="w-7 sm:w-8 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-35 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>

            {/* Total Diterima Summary Bar */}
            <div className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <Package className="w-4 h-4 text-primary shrink-0" />
                <span>Total Received</span>
              </div>
              <span className="font-bold text-foreground tabular-nums">
                {totalReceivedLabel}
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </section>

          {/* Full-Width Emerald Submit Button */}
          <Button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm gap-2 shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? "Processing..." : "Confirm Receiving"}</span>
          </Button>
        </form>
      )}
    </div>
  );
}
