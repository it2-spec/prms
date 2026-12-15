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
      ? "text-muted-foreground bg-muted"
      : summary.changePercent > 0
      ? "text-red-700 bg-red-500/15 dark:text-red-400"
      : "text-emerald-700 bg-emerald-500/15 dark:text-emerald-400";

  return (
    <div className="space-y-6">
      {/* Grafik #1: Kenaikan Harga per Barang */}
      <div ref={chartSectionRef}>
        <Card bodyClassName="!p-5">
          <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <TrendingUp className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Item Price Trend Chart
                </h2>
                <p className="text-xs text-muted-foreground">
                  Based on actual PO unit prices by issue date, split by supplier
                </p>
              </div>
            </div>

            {/* Searchable Item Picker */}
            <div className="relative w-full lg:w-96">
              <label htmlFor="bi-item-search" className="sr-only">
                Search and select an item
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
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
                  placeholder="Search item code or name..."
                  className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
                {(dropdownOpen || selectedItemId) && (
                  <button
                    type="button"
                    aria-label="Close or reset item search"
                    onClick={() => {
                      if (dropdownOpen) {
                        setDropdownOpen(false);
                        setSearchQuery("");
                      } else {
                        onSelectItem("");
                      }
                    }}
                    className="absolute right-2 cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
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
                  <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover text-popover-foreground py-1 shadow-lg">
                    {filteredItems.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No items found
                      </div>
                    ) : (
                      filteredItems.map((it) => {
                        const isPicked = it.id === activeItem?.id;
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => handlePickItem(it.id)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/60 ${
                              isPicked ? "bg-amber-500/15 font-semibold text-foreground" : "text-foreground/90"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{it.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {it.code} {it.unit ? `: ${it.unit}` : ""}
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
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
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">Period Start Price</div>
                <div className="mt-0.5 text-sm font-bold text-foreground">
                  {formatMoney(summary.startPrice, currency)}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">Latest Price</div>
                <div className="mt-0.5 text-sm font-bold text-foreground">
                  {formatMoney(summary.endPrice, currency)}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">Price Change</div>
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
                  <span className="truncate text-[11px] text-muted-foreground">
                    ({summary.changeAmount >= 0 ? "+" : ""}
                    {formatMoney(summary.changeAmount, currency)})
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Min / Max Range ({summary.pointCount} POs)
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-foreground/90">
                  {formatMoney(summary.minPrice, currency)} to{" "}
                  {formatMoney(summary.maxPrice, currency)}
                </div>
              </div>
            </div>
          ) : null}

          {/* Line Chart */}
          <div className="mt-5">
            {points.length === 0 ? (
              <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
                {activeItem
                  ? `No PO transactions with price > 0 for "${activeItem.name}" in this date range.`
                  : "Select an item in the top right to view price trends by supplier."}
              </div>
            ) : (
              <div className="h-80 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={points}
                    margin={{ top: 12, right: 20, left: 10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) =>
                        currency === "IDR"
                          ? Number(v).toLocaleString("id-ID")
                          : formatMoney(Number(v), currency)
                      }
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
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
                          <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                            <div className="font-bold text-foreground">{pt.poNumber}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDateOnly(pt.dateIso)}
                            </div>
                            <div className="mt-1 text-foreground/90">
                              Supplier: <span className="font-semibold">{pt.supplierName}</span>
                            </div>
                            <div className="text-foreground">
                              Price:{" "}
                              <span className="font-bold">
                                {formatMoney(pt.unitPrice, currency)}
                              </span>{" "}
                              {activeItem?.unit ? `/ ${activeItem.unit}` : ""}
                            </div>
                            <div className="text-muted-foreground">
                              PO Qty: {Number(pt.qty).toLocaleString("id-ID")}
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
                        dot={{ r: 4, fill: sup.color, stroke: "var(--background)", strokeWidth: 1.5 }}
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
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-bold text-foreground">
            Top Price Increases (Price Variance Alert)
          </h2>
          <p className="text-xs text-muted-foreground">
            Shows items with at least 2 PO purchases in the active range. Click a row to view the chart above.
          </p>
        </div>

        {data.priceAlerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No items with at least 2 PO transactions in this filter range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-foreground">
              <thead className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Start Price</th>
                  <th className="px-4 py-3 text-right">Latest Price</th>
                  <th className="px-4 py-3 text-right">Variance</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-center">Frequency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.priceAlerts.map((alert) => {
                  const isActive = alert.itemId === activeItem?.id;
                  const badgeTone =
                    alert.deltaPercent > 0
                      ? "bg-red-500/15 text-red-700 border-red-500/30 dark:text-red-400"
                      : alert.deltaPercent < 0
                      ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-400"
                      : "bg-muted text-muted-foreground border-border";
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
                      className={`cursor-pointer transition-colors hover:bg-amber-500/10 focus-visible:bg-amber-500/15 focus-visible:outline-none ${
                        isActive ? "bg-amber-500/15" : "bg-card"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{alert.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {alert.code} : {formatDateOnly(alert.firstDate)} to{" "}
                          {formatDateOnly(alert.latestDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {formatMoney(alert.firstPrice, alert.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-foreground">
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
                      <td className="px-4 py-3 text-center text-muted-foreground">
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
