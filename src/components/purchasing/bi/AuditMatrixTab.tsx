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
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#14213D]/10 text-[#14213D]">
              <FileSearch className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Audit Kelengkapan Nomor Urut PO ({year})
              </h2>
              <p className="text-xs text-slate-500">
                Mendeteksi nomor urut PO (0001, 0002, dst.) yang belum terupload di tahun terpilih
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <label htmlFor="audit-year-select" className="text-xs font-semibold text-slate-600">
              Tahun Audit:
            </label>
            <select
              id="audit-year-select"
              value={selectedYear || String(year)}
              onChange={(e) => onChangeYear(e.target.value)}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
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
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
            <div className="text-[11px] font-medium text-slate-500">Total PO Terdata ({year})</div>
            <div className="mt-0.5 text-lg font-extrabold text-[#14213D]">
              {sequenceAudit.totalInYear.toLocaleString("id-ID")} PO
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
            <div className="text-[11px] font-medium text-slate-500">Rentang Nomor Urut</div>
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              {sequenceAudit.minSeq !== null && sequenceAudit.maxSeq !== null
                ? `${String(sequenceAudit.minSeq).padStart(4, "0")} s/d ${String(
                    sequenceAudit.maxSeq,
                  ).padStart(4, "0")}`
                : "Belum ada nomor urut"}
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
            <div className="text-[11px] font-medium text-slate-500">Nomor PO Bolong</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold">
              {sequenceAudit.totalInYear === 0 ? (
                <span className="text-slate-400">Belum ada data</span>
              ) : sequenceAudit.totalMissingCount === 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Lengkap (0 bolong)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {sequenceAudit.totalMissingCount} nomor terlewat
                </span>
              )}
            </div>
          </div>
        </div>

        {sequenceAudit.totalMissingCount > 0 && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="text-xs font-bold text-amber-900 mb-2">
              Daftar Nomor Urut PO yang Belum Terupload{" "}
              {sequenceAudit.totalMissingCount > 100
                ? "(menampilkan 100 pertama)"
                : ""}
              :
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {sequenceAudit.missingPoNumbers.map((m) => (
                <span
                  key={m.sequence}
                  className="rounded-md border border-amber-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900"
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
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Matriks Rekap PO 12 Bulan ({year}) - Supplier x Bulan
          </h2>
          <p className="text-xs text-slate-500">
            Menampilkan jumlah PO aktif & nilai per supplier tiap bulan untuk mengecek kelengkapan upload 1 tahun. Klik nama supplier untuk memfilter dashboard.
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Belum ada PO aktif pada tahun {year}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-slate-700">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 min-w-52">
                    Supplier
                  </th>
                  <th className="px-2 py-3 text-center">Curr</th>
                  {MONTH_LABELS.map((m) => (
                    <th key={m} className="px-2 py-3 text-center min-w-16">
                      {m}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right min-w-28 bg-slate-100/70">
                    Total {year}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.supplierId} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-100">
                      <button
                        type="button"
                        onClick={() => onSelectSupplier(row.supplierId)}
                        className="cursor-pointer text-left hover:text-[#D97706] transition-colors"
                      >
                        <div className="font-semibold text-slate-900">{row.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{row.code}</div>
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
                            : "Tidak ada PO"
                        }
                        className={`px-2 py-2.5 text-center border-l border-slate-50 ${
                          cell.poCount > 0 ? "bg-emerald-50/40" : "text-slate-300"
                        }`}
                      >
                        {cell.poCount > 0 ? (
                          <div>
                            <div className="font-bold text-[#14213D]">{cell.poCount}</div>
                            <div className="text-[10px] text-slate-500 whitespace-nowrap">
                              {formatCompactCurrency(cell.totalAmount, row.currency)}
                            </div>
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-right bg-slate-50/80 border-l border-slate-200">
                      <div className="font-bold text-slate-900">{row.totalPoCount} PO</div>
                      <div className="text-[10px] font-semibold text-slate-600 whitespace-nowrap">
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
