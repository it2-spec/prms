"use client";

import React from "react";
import { AlertTriangle, Calendar, CheckCircle2, FileSearch } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { formatCompactCurrency, formatMoney } from "@/lib/format";
import type { PurchasingAnalyticsResponse } from "@/lib/purchasing-analytics-types";

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface AuditMatrixTabProps {
  data: PurchasingAnalyticsResponse;
  selectedYear: string;
  onChangeYear: (year: string) => void;
  onSelectSupplier: (supplierId: string) => void;
}

export function AuditMatrixTab({
  data,
  selectedYear,
  onChangeYear,
  onSelectSupplier,
}: AuditMatrixTabProps) {
  const { year, availableYears, rows, sequenceAudit } = data.auditMatrix;

  return (
    <div className="space-y-6">
      {/* Deteksi Nomor Urut PO Bolong */}
      <Card bodyClassName="!p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileSearch className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-foreground">
                PO Sequence Number Completeness Audit ({year})
              </h2>
              <p className="text-xs text-muted-foreground">
                Detects missing PO sequence numbers (0001, 0002, etc.) not yet uploaded in the selected year
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="audit-year-select" className="text-xs font-semibold text-muted-foreground">
              Audit Year:
            </label>
            <select
              id="audit-year-select"
              value={selectedYear || String(year)}
              onChange={(e) => onChangeYear(e.target.value)}
              className="cursor-pointer rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-bold text-foreground"
            >
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Recorded POs ({year})</div>
            <div className="mt-0.5 text-lg font-extrabold text-foreground">
              {sequenceAudit.totalInYear.toLocaleString("id-ID")} POs
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Sequence Range</div>
            <div className="mt-0.5 text-sm font-bold text-foreground">
              {sequenceAudit.minSeq !== null && sequenceAudit.maxSeq !== null
                ? `${String(sequenceAudit.minSeq).padStart(4, "0")} to ${String(
                    sequenceAudit.maxSeq,
                  ).padStart(4, "0")}`
                : "No sequence numbers yet"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Missing PO Numbers</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold">
              {sequenceAudit.totalInYear === 0 ? (
                <span className="text-muted-foreground">No data yet</span>
              ) : sequenceAudit.totalMissingCount === 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Complete (0 gaps)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {sequenceAudit.totalMissingCount} skipped numbers
                </span>
              )}
            </div>
          </div>
        </div>

        {sequenceAudit.totalMissingCount > 0 && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="text-xs font-bold text-amber-800 dark:text-amber-300 mb-2">
              Missing PO Sequence Numbers{" "}
              {sequenceAudit.totalMissingCount > 100
                ? "(showing first 100)"
                : ""}
              :
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {sequenceAudit.missingPoNumbers.map((m) => (
                <span
                  key={m.sequence}
                  className="rounded-md border border-amber-500/30 bg-background px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300"
                >
                  #{m.formatted}
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Matriks Rekap PO 12 Bulan (Supplier x Jan..Des) */}
      <Card bodyClassName="!p-0">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-bold text-foreground">
            12-Month PO Summary Matrix ({year}) - Supplier x Month
          </h2>
          <p className="text-xs text-muted-foreground">
            Shows active PO counts and monthly spend per supplier to verify full-year upload completeness. Click a supplier name to filter the dashboard.
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No active POs in {year}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-foreground">
              <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-10 bg-muted px-4 py-3 min-w-52">
                    Supplier
                  </th>
                  <th className="px-2 py-3 text-center">Curr</th>
                  {MONTH_LABELS.map((m) => (
                    <th key={m} className="px-2 py-3 text-center min-w-16">
                      {m}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right min-w-28 bg-muted">
                    Total {year}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.supplierId} className="hover:bg-muted/40">
                    <td className="sticky left-0 z-10 bg-card px-4 py-2.5 border-r border-border">
                      <button
                        type="button"
                        onClick={() => onSelectSupplier(row.supplierId)}
                        className="cursor-pointer text-left hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                      >
                        <div className="font-semibold text-foreground">{row.name}</div>
                        <div className="text-[10px] font-mono text-muted-foreground">{row.code}</div>
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <Badge
                        color={
                          row.currency === "JPY"
                            ? "purple"
                            : row.currency === "USD"
                            ? "blue"
                            : "slate"
                        }
                      >
                        {row.currency}
                      </Badge>
                    </td>
                    {row.months.map((cell) => (
                      <td
                        key={cell.month}
                        title={
                          cell.poCount > 0
                            ? `${cell.poCount} PO | ${formatMoney(cell.totalAmount, row.currency)}`
                            : "No POs"
                        }
                        className={`px-2 py-2.5 text-center border-l border-border/50 ${
                          cell.poCount > 0 ? "bg-emerald-500/10" : "text-muted-foreground/40"
                        }`}
                      >
                        {cell.poCount > 0 ? (
                          <div>
                            <div className="font-bold text-foreground">{cell.poCount}</div>
                            <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                              {formatCompactCurrency(cell.totalAmount, row.currency)}
                            </div>
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-right bg-muted/50 border-l border-border">
                      <div className="font-bold text-foreground">{row.totalPoCount} PO</div>
                      <div className="text-[10px] font-semibold text-muted-foreground whitespace-nowrap">
                        {formatMoney(row.totalAmount, row.currency)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
