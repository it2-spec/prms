"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Check,
  FileText,
  Hash,
  Info,
  Package,
  QrCode,
  Truck,
  Warehouse,
} from "lucide-react";
import SearchableSelect from "@/components/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatAccountingNumber } from "@/lib/format";

type PODetailItem = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string | null;
  packageUnit: string | null;
  packageSize: number;
  qty: number;
  deliveredQty: number;
  outstanding: number; // in base unit
  pkgOutstanding: number; // whole packaging or base unit
};

type POOption = {
  id: string;
  poNumber: string;
  poDate: string;
  warehouseName: string;
  totalItems: number;
  totalOrderedQty: number;
  primaryUnit: string;
  details: PODetailItem[];
};

type InitialPO = POOption | null;

function getTodayString(): string {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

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

function getRowDisplayUnit(d: PODetailItem): {
  hasPackaging: boolean;
  baseUnit: string;
  displayUnit: string;
} {
  const baseUnit = d.unit || "Pcs";
  const hasPackaging = Boolean(d.packageUnit && d.packageSize > 1);
  const displayUnit = hasPackaging ? d.packageUnit! : baseUnit;
  return { hasPackaging, baseUnit, displayUnit };
}

export default function DeliveryForm({
  selectablePOs,
  initialPO,
  createDelivery,
}: {
  selectablePOs: POOption[];
  initialPO: InitialPO;
  createDelivery: (formData: FormData) => Promise<{ error?: string; redirect?: string }>;
}) {
  const poOptions = useMemo(() => {
    if (
      initialPO &&
      initialPO.details.some((d) => d.pkgOutstanding > 0) &&
      !selectablePOs.some((p) => p.id === initialPO.id)
    ) {
      return [initialPO, ...selectablePOs];
    }
    return selectablePOs;
  }, [selectablePOs, initialPO]);

  const [selectedPOId, setSelectedPOId] = useState(
    initialPO?.id ?? poOptions[0]?.id ?? ""
  );
  const [suratJalan, setSuratJalan] = useState("");
  const [shipDate, setShipDate] = useState(getTodayString);
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  const selectedPO = poOptions.find((p) => p.id === selectedPOId) ?? null;
  const details = selectedPO?.details ?? [];

  function setPkgQty(detailId: string, value: number, maxPkg: number) {
    const cleanValue = Number.isFinite(value) ? value : 0;
    const valInt = Math.floor(Math.max(0, cleanValue));
    const clamped = Math.min(valInt, maxPkg);
    setQtys((prev) => ({ ...prev, [detailId]: clamped }));
  }

  function toggleRow(detail: PODetailItem, checked: boolean) {
    setQtys((prev) => ({
      ...prev,
      [detail.id]: checked ? detail.pkgOutstanding : 0,
    }));
  }

  const selectedDetails = details.filter((d) => (qtys[d.id] || 0) > 0);
  const selectedItemCount = selectedDetails.length;
  const allSelected = details.length > 0 && selectedItemCount === details.length;
  const someSelected = selectedItemCount > 0 && selectedItemCount < details.length;

  function toggleAllRows(checked: boolean) {
    if (!checked) {
      setQtys({});
      return;
    }
    const next: Record<string, number> = {};
    for (const d of details) {
      next[d.id] = d.pkgOutstanding;
    }
    setQtys(next);
  }

  const totalShipmentLabel = useMemo(() => {
    if (selectedDetails.length === 0) return "0";
    const unitTotals = new Map<string, number>();
    let totalBaseQty = 0;
    const baseUnits = new Set<string>();

    for (const d of selectedDetails) {
      const qty = qtys[d.id] || 0;
      const { displayUnit, baseUnit } = getRowDisplayUnit(d);
      unitTotals.set(displayUnit, (unitTotals.get(displayUnit) || 0) + qty);
      totalBaseQty += qty * (d.packageSize || 1);
      baseUnits.add(baseUnit);
    }

    if (unitTotals.size === 1) {
      const [[unit, sum]] = Array.from(unitTotals.entries());
      const formattedSum = formatAccountingNumber(sum, 0);
      const singleBaseUnit = baseUnits.size === 1 ? Array.from(baseUnits)[0] : null;
      if (singleBaseUnit && singleBaseUnit.toLowerCase() !== unit.toLowerCase()) {
        return `${formattedSum} ${unit} (${formatAccountingNumber(totalBaseQty, 0)} ${singleBaseUnit})`;
      }
      return `${formattedSum} ${unit}`;
    }

    const combinedCount = Array.from(unitTotals.values()).reduce((a, b) => a + b, 0);
    return `${formatAccountingNumber(combinedCount, 0)} units`;
  }, [selectedDetails, qtys]);

  const step1Done = Boolean(selectedPOId && suratJalan.trim() && shipDate);
  const step2Done = step1Done && selectedItemCount > 0;

  const steps = [
    {
      num: 1,
      title: "Delivery Details",
      desc: "Complete shipment information",
      done: step1Done,
      active: !step1Done,
    },
    {
      num: 2,
      title: "Select Items",
      desc: "Choose items & ship quantities",
      done: step2Done,
      active: step1Done && !step2Done,
    },
    {
      num: 3,
      title: "Confirm",
      desc: "Review and create delivery",
      done: false,
      active: step2Done,
    },
  ];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (!selectedPOId) {
      setError("Purchase Order is required.");
      setSubmitting(false);
      return;
    }

    if (!suratJalan.trim()) {
      setError("Delivery Note number is required.");
      setSubmitting(false);
      return;
    }

    const payload = details
      .filter((d) => (qtys[d.id] || 0) > 0)
      .map((d) => ({
        purchaseOrderDetailId: d.id,
        itemId: d.itemId,
        qty: qtys[d.id] || 0,
      }));

    if (!payload.length) {
      setError("Select at least one item and enter a Ship Qty greater than 0.");
      setSubmitting(false);
      return;
    }

    const fd = new FormData();
    fd.set("poId", selectedPOId);
    fd.set("suratJalan", suratJalan.trim());
    fd.set("shipDate", shipDate);
    fd.set("details", JSON.stringify(payload));

    const res = await createDelivery(fd);
    if (res?.error) {
      setError(res.error);
      setSubmitting(false);
    } else if (res?.redirect) {
      router.push(res.redirect);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* Page Title Header */}
      <div className="flex items-start gap-3.5">
        <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
          <Truck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
            Create Delivery
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Create a delivery note for shipping items against a Purchase Order.
          </p>
        </div>
      </div>

      {/* Main 3-Column Responsive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_300px] gap-6 items-start">
        {/* Left Column: Stepper */}
        <aside className="lg:sticky lg:top-6">
          {/* Mobile Horizontal Stepper */}
          <div className="flex lg:hidden items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
            {steps.map((step, idx) => (
              <div key={step.num} className="flex items-center gap-2 min-w-0 flex-1">
                <div
                  className={`size-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border transition-colors ${
                    step.done
                      ? "bg-primary text-primary-foreground border-primary"
                      : step.active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {step.done ? <Check className="w-3.5 h-3.5" /> : step.num}
                </div>
                <span
                  className={`text-[11px] font-semibold truncate ${
                    step.active || step.done ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {step.title}
                </span>
                {idx < steps.length - 1 && (
                  <div className="h-px bg-border flex-1 hidden sm:block" />
                )}
              </div>
            ))}
          </div>

          {/* Desktop Vertical Connected Stepper */}
          <div className="hidden lg:flex flex-col pt-1">
            {steps.map((step, idx) => {
              const isHighlighted = step.active || step.done;
              return (
                <div key={step.num} className="relative flex gap-3 pb-7 last:pb-0">
                  {idx < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[13px] top-7 bottom-0 w-px ${
                        step.done ? "bg-primary/50" : "bg-border"
                      }`}
                    />
                  )}
                  <div
                    className={`relative z-10 size-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border transition-colors ${
                      step.done || step.active
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-card text-muted-foreground border-border"
                    }`}
                  >
                    {step.done ? <Check className="w-3.5 h-3.5" /> : step.num}
                  </div>
                  <div className="pt-0.5 min-w-0">
                    <p
                      className={`text-xs font-semibold leading-tight ${
                        isHighlighted ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Column: Delivery Form Cards */}
        <div className="space-y-5 min-w-0">
          {/* Card 1: Delivery Details */}
          <section className="bg-card text-card-foreground border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-foreground">1. Delivery Details</h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-foreground">
                  Purchase Order <span className="text-destructive">*</span>
                </Label>
                <SearchableSelect
                  options={poOptions.map((p) => ({ value: p.id, label: p.poNumber }))}
                  value={selectedPOId}
                  onChange={(val) => {
                    setSelectedPOId(val);
                    setQtys({});
                    setError(null);
                  }}
                  placeholder="Select Purchase Order..."
                  searchPlaceholder="Search PO number..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="suratJalan" className="text-xs font-semibold text-foreground">
                  Delivery Note No. <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="suratJalan"
                  value={suratJalan}
                  onChange={(e) => setSuratJalan(e.target.value)}
                  required
                  placeholder="DN-2026-001"
                  className="h-10 bg-background text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="shipDate" className="text-xs font-semibold text-foreground">
                  Ship Date <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="shipDate"
                  type="date"
                  value={shipDate}
                  onChange={(e) => setShipDate(e.target.value)}
                  required
                  className="h-10 bg-background text-sm"
                />
              </div>
            </div>

            {selectedPO ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" />
                <span>
                  This delivery will be created for:{" "}
                  <strong className="font-mono">{selectedPO.poNumber}</strong> (
                  {details.length} {details.length === 1 ? "item" : "items"} remaining).
                </span>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>There are no active POs with remaining items ready to ship.</span>
              </div>
            )}
          </section>

          {/* Card 2: Select Delivery Items */}
          <section className="bg-card text-card-foreground border border-border rounded-2xl shadow-xs overflow-hidden">
            <div className="p-5 pb-4">
              <h2 className="text-sm font-bold text-foreground">2. Select Delivery Items</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Check the items to ship and adjust the quantity in the Ship Qty column.
              </p>
            </div>

            {!selectedPO || details.length === 0 ? (
              <div className="px-5 pb-8 pt-2 text-center">
                <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 px-4 text-xs text-muted-foreground">
                  No items with remaining shipment balance for the selected PO.
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground">
                      <tr>
                        <th className="pl-5 pr-2 py-3 w-10">
                          <Checkbox
                            aria-label="Select all items"
                            checked={allSelected}
                            indeterminate={someSelected}
                            onCheckedChange={(checked) => toggleAllRows(Boolean(checked))}
                          />
                        </th>
                        <th className="px-3 py-3 min-w-[200px]">Item &amp; Description</th>
                        <th className="px-3 py-3 whitespace-nowrap">PO Outstanding</th>
                        <th className="px-3 py-3 whitespace-nowrap">Remaining Qty</th>
                        <th className="px-3 py-3 whitespace-nowrap">
                          Ship Qty <span className="text-destructive">*</span>
                        </th>
                        <th className="pr-5 pl-3 py-3 whitespace-nowrap">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {details.map((d) => {
                        const { hasPackaging, baseUnit, displayUnit } = getRowDisplayUnit(d);
                        const currentQty = qtys[d.id] ?? 0;
                        const isChecked = currentQty > 0;
                        const convertedBaseQty = currentQty * d.packageSize;

                        return (
                          <tr
                            key={d.id}
                            className={`transition-colors ${
                              isChecked ? "bg-primary/5" : "hover:bg-muted/30"
                            }`}
                          >
                            <td className="pl-5 pr-2 py-3.5 align-middle">
                              <Checkbox
                                aria-label={`Select ${d.itemName}`}
                                checked={isChecked}
                                onCheckedChange={(checked) => toggleRow(d, Boolean(checked))}
                              />
                            </td>

                            <td className="px-3 py-3.5 align-middle">
                              <p className="font-semibold text-foreground leading-snug">
                                {d.itemName}
                              </p>
                              <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                                {d.itemCode}
                                {hasPackaging
                                  ? ` · 1 ${d.packageUnit} = ${formatAccountingNumber(
                                      d.packageSize,
                                      0
                                    )} ${baseUnit}`
                                  : ""}
                              </p>
                            </td>

                            <td className="px-3 py-3.5 align-middle whitespace-nowrap text-muted-foreground tabular-nums">
                              {formatAccountingNumber(d.outstanding, 0)} {baseUnit}
                            </td>

                            <td className="px-3 py-3.5 align-middle whitespace-nowrap font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                              {formatAccountingNumber(d.pkgOutstanding, 0)} {displayUnit}
                            </td>

                            <td className="px-3 py-3.5 align-middle">
                              <Input
                                type="number"
                                step={1}
                                min={0}
                                max={d.pkgOutstanding}
                                value={currentQty}
                                onChange={(e) =>
                                  setPkgQty(d.id, Number(e.target.value), d.pkgOutstanding)
                                }
                                className="w-24 h-8 bg-background text-xs font-semibold tabular-nums"
                              />
                            </td>

                            <td className="pr-5 pl-3 py-3.5 align-middle whitespace-nowrap">
                              <span className="font-medium text-foreground">{displayUnit}</span>
                              {hasPackaging && currentQty > 0 && (
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                  = {formatAccountingNumber(convertedBaseQty, 0)} {baseUnit}
                                </p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Card 2 Summary Footer */}
                <div className="border-t border-border bg-muted/30 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <Package className="w-4 h-4 text-muted-foreground" />
                    <span>
                      {selectedItemCount} {selectedItemCount === 1 ? "item" : "items"} selected
                    </span>
                  </div>
                  <div className="font-semibold text-foreground tabular-nums">
                    Total Shipment: {totalShipmentLabel}
                  </div>
                </div>
              </>
            )}
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Summary Cards */}
        <aside className="lg:sticky lg:top-6 space-y-4">
          {/* Card A: PO Summary */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-foreground">PO Summary</h3>

            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>PO Number</span>
                </dt>
                <dd className="font-mono font-bold text-foreground text-right truncate">
                  {selectedPO?.poNumber || "-"}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>PO Date</span>
                </dt>
                <dd className="font-semibold text-foreground text-right">
                  {formatDateShort(selectedPO?.poDate)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Warehouse className="w-3.5 h-3.5 shrink-0" />
                  <span>Destination Warehouse</span>
                </dt>
                <dd className="font-semibold text-foreground text-right truncate">
                  {selectedPO?.warehouseName || "-"}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  <span>Total Items</span>
                </dt>
                <dd className="font-semibold text-foreground text-right tabular-nums">
                  {selectedPO
                    ? `${selectedPO.totalItems} ${selectedPO.totalItems === 1 ? "item" : "items"}`
                    : "-"}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Hash className="w-3.5 h-3.5 shrink-0" />
                  <span>Total Qty</span>
                </dt>
                <dd className="font-semibold text-foreground text-right tabular-nums">
                  {selectedPO
                    ? `${formatAccountingNumber(selectedPO.totalOrderedQty, 0)} ${
                        selectedPO.primaryUnit
                      }`
                    : "-"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Card B: Delivery Summary */}
          <div className="bg-card text-card-foreground border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-foreground shrink-0" />
              <h3 className="text-sm font-bold text-foreground">Delivery Summary</h3>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Items to Ship</dt>
                <dd className="font-bold text-foreground tabular-nums">
                  {selectedItemCount} {selectedItemCount === 1 ? "item" : "items"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Total Shipment</dt>
                <dd className="font-bold text-foreground tabular-nums text-right">
                  {totalShipmentLabel}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-3 text-[11px] text-blue-700 dark:text-blue-300 flex items-start gap-2 leading-snug">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Make sure shipment quantities do not exceed the remaining PO balance.</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
        <Link href="/supplier/deliveries">
          <Button type="button" variant="outline" className="h-9 px-4 text-xs font-semibold">
            Cancel
          </Button>
        </Link>
        <Button
          type="submit"
          disabled={submitting || !selectedPO || selectedItemCount === 0}
          className="h-9 px-4 gap-2 text-xs font-semibold cursor-pointer"
        >
          <QrCode className="w-4 h-4" />
          <span>{submitting ? "Saving..." : "Create Delivery & Generate QR"}</span>
        </Button>
      </div>
    </form>
  );
}
