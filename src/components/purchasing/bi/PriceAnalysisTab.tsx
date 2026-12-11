"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus, Search, TrendingUp, X } from "lucide-react";
import { Card } from "@/components/ui";
import { formatDateOnly, formatMoney } from "@/lib/format";
import type { PurchasingAnalyticsResponse } from "@/lib/purchasing-analytics-types";

interface PriceAnalysisTabProps {
  data: PurchasingAnalyticsResponse;
  selectedItemId: string;
  onSelectItem: (itemId: string) => void;
}

export function PriceAnalysisTab({
  data,
  selectedItemId,
  onSelectItem,
}: PriceAnalysisTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const chartSectionRef = useRef<HTMLDivElement>(null);

  const activeItem = data.selectedItemPriceTrend.item;
  const summary = data.selectedItemPriceTrend.summary;
  const supplierSeries = data.selectedItemPriceTrend.suppliers;
  const points = data.selectedItemPriceTrend.points;
  const currency = activeItem?.currency ?? "IDR";

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.meta.items.slice(0, 40);
    return data.meta.items
      .filter(
        (it) =>
          it.name.toLowerCase().includes(q) || it.code.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [data.meta.items, searchQuery]);

  const handlePickItem = (itemId: string) => {
    onSelectItem(itemId);
    setDropdownOpen(false);
    setSearchQuery("");
  };

  const handleAlertRowClick = (itemId: string) => {
    onSelectItem(itemId);
    chartSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const changeColor =
    !summary || summary.changePercent === 0
      ? "text-slate-700 bg-slate-100"
      : summary.changePercent > 0
      ? "text-red-700 bg-red-50"
      : "text-emerald-700 bg-emerald-50";

  return (
    <div className="space-y-6">
      {/* Grafik #1: Kenaikan Harga per Barang */}
      <div ref={chartSectionRef}>
        <Card bodyClassName="!p-5">
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D97706]/10 text-[#D97706]">
                <TrendingUp className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Grafik Kenaikan Harga per Barang
                </h2>
                <p className="text-xs text-slate-500">
                  Berdasarkan harga satuan aktual di PO per tanggal terbit, dipisah per supplier
                </p>
              </div>
            </div>

            {/* Searchable Item Picker */}
            <div className="relative w-full lg:w-96">
              <label htmlFor="bi-item-search" className="sr-only">
                Cari dan pilih barang
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="bi-item-search"
                  type="text"
                  value={
                    dropdownOpen
                      ? searchQuery
                      : activeItem
                      ? `${activeItem.code} - ${activeItem.name}`
                      : searchQuery
                  }
                  onFocus={() => {
                    setDropdownOpen(true);
                    setSearchQuery("");
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Cari kode atau nama barang..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#14213D] focus:outline-none focus:ring-2 focus:ring-[#14213D]/15"
                />
                {(dropdownOpen || selectedItemId) && (
                  <button
                    type="button"
                    aria-label="Tutup atau reset pencarian barang"
                    onClick={() => {
                      if (dropdownOpen) {
                        setDropdownOpen(false);
                        setSearchQuery("");
                      } else {
                        onSelectItem("");
                      }
                    }}
                    className="absolute right-2 cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {dropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setDropdownOpen(false)}
                  />
                  <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                    {filteredItems.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-400">
                        Barang tidak ditemukan
                      </div>
                    ) : (
                      filteredItems.map((it) => {
                        const isPicked = it.id === activeItem?.id;
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => handlePickItem(it.id)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 ${
                              isPicked ? "bg-amber-50 font-semibold text-[#14213D]" : "text-slate-700"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{it.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {it.code} {it.unit ? `: ${it.unit}` : ""}
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {it.poCount} PO
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Summary Strip */}
          {summary && activeItem ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">Harga Awal Rentang</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatMoney(summary.startPrice, currency)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">Harga Terakhir</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatMoney(summary.endPrice, currency)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">Perubahan Harga</div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-xs font-bold ${changeColor}`}
                  >
                    {summary.changePercent > 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : summary.changePercent < 0 ? (
                      <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {summary.changePercent > 0 ? "+" : ""}
                    {summary.changePercent}%
                  </span>
                  <span className="truncate text-[11px] text-slate-500">
                    ({summary.changeAmount >= 0 ? "+" : ""}
                    {formatMoney(summary.changeAmount, currency)})
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] font-medium text-slate-500">
                  Rentang Min / Max ({summary.pointCount} PO)
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                  {formatMoney(summary.minPrice, currency)} s/d{" "}
                  {formatMoney(summary.maxPrice, currency)}
                </div>
              </div>
            </div>
          ) : null}

          {/* Line Chart */}
          <div className="mt-5">
            {points.length === 0 ? (
              <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-sm text-slate-400">
                {activeItem
                  ? `Belum ada transaksi PO dengan harga > 0 untuk "${activeItem.name}" pada rentang waktu ini.`
                  : "Pilih barang di kanan atas untuk melihat pergerakan harga per supplier."}
              </div>
            ) : (
              <div className="h-80 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={points}
                    margin={{ top: 12, right: 20, left: 10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      axisLine={{ stroke: "#CBD5E1" }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) =>
                        currency === "IDR"
                          ? Number(v).toLocaleString("id-ID")
                          : formatMoney(Number(v), currency)
                      }
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      axisLine={false}
                      tickLine={false}
                      width={78}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as {
                          poNumber: string;
                          dateIso: string;
                          supplierName: string;
                          unitPrice: number;
                          qty: number;
                        };
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                            <div className="font-bold text-slate-900">{pt.poNumber}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatDateOnly(pt.dateIso)}
                            </div>
                            <div className="mt-1 text-slate-700">
                              Supplier: <span className="font-semibold">{pt.supplierName}</span>
                            </div>
                            <div className="text-slate-900">
                              Harga:{" "}
                              <span className="font-bold">
                                {formatMoney(pt.unitPrice, currency)}
                              </span>{" "}
                              {activeItem?.unit ? `/ ${activeItem.unit}` : ""}
                            </div>
                            <div className="text-slate-500">
                              Qty PO: {Number(pt.qty).toLocaleString("id-ID")}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                    {supplierSeries.map((sup) => (
                      <Line
                        key={sup.key}
                        type="monotone"
                        dataKey={sup.key}
                        name={sup.name}
                        stroke={sup.color}
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4, fill: sup.color, stroke: "#FFFFFF", strokeWidth: 1.5 }}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Price Variance Alert Table */}
      <Card bodyClassName="!p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Top Barang Kenaikan Harga Tertinggi (Price Variance Alert)
          </h2>
          <p className="text-xs text-slate-500">
            Menampilkan barang dengan minimal 2 riwayat pembelian PO dalam rentang aktif. Klik baris untuk melihat grafik di atas.
          </p>
        </div>

        {data.priceAlerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Belum ada barang dengan minimal 2 transaksi PO pada rentang filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-slate-700">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Barang</th>
                  <th className="px-4 py-3 text-right">Harga Awal</th>
                  <th className="px-4 py-3 text-right">Harga Akhir</th>
                  <th className="px-4 py-3 text-right">Selisih</th>
                  <th className="px-4 py-3 text-right">Perubahan</th>
                  <th className="px-4 py-3 text-center">Frekuensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.priceAlerts.map((alert) => {
                  const isActive = alert.itemId === activeItem?.id;
                  const badgeTone =
                    alert.deltaPercent > 0
                      ? "bg-red-50 text-red-700 border-red-200"
                      : alert.deltaPercent < 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-600 border-slate-200";
                  return (
                    <tr
                      key={alert.itemId}
                      onClick={() => handleAlertRowClick(alert.itemId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleAlertRowClick(alert.itemId);
                        }
                      }}
                      tabIndex={0}
                      className={`cursor-pointer transition-colors hover:bg-amber-50/40 focus-visible:bg-amber-50 focus-visible:outline-none ${
                        isActive ? "bg-amber-50/70" : "bg-white"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{alert.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {alert.code} : {formatDateOnly(alert.firstDate)} s/d{" "}
                          {formatDateOnly(alert.latestDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {formatMoney(alert.firstPrice, alert.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatMoney(alert.latestPrice, alert.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {alert.deltaAmount >= 0 ? "+" : ""}
                        {formatMoney(alert.deltaAmount, alert.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeTone}`}
                        >
                          {alert.deltaPercent > 0 ? "+" : ""}
                          {alert.deltaPercent}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-slate-500">
                        {alert.pointCount} PO ({alert.supplierCount} Sup)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
