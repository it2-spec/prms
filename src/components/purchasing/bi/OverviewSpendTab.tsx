"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Badge, Card, statusColor } from "@/components/ui";
import {
  PO_STATUS_LABEL,
  formatCompactCurrency,
  formatDateOnly,
  formatMoney,
} from "@/lib/format";
import type { PurchasingAnalyticsResponse } from "@/lib/purchasing-analytics-types";

interface OverviewSpendTabProps {
  data: PurchasingAnalyticsResponse;
  activeSupplierId: string;
  activeDepartment: string;
  onToggleSupplier: (supplierId: string) => void;
  onToggleDepartment: (department: string) => void;
  onInspectItemPrice: (itemId: string) => void;
}

function truncateLabel(value: string, maxLen = 18): string {
  if (!value) return "-";
  return value.length > maxLen ? `${value.slice(0, maxLen - 1)}...` : value;
}

export function OverviewSpendTab({
  data,
  activeSupplierId,
  activeDepartment,
  onToggleSupplier,
  onToggleDepartment,
  onInspectItemPrice,
}: OverviewSpendTabProps) {
  const [supplierMetric, setSupplierMetric] = useState<"amount" | "count">("amount");
  const currency = data.meta.activeCurrency || "IDR";

  const kpiCards = [
    {
      label: `Total Belanja PO (${currency})`,
      value: formatCompactCurrency(data.kpis.totalSpend, currency),
      sub: formatMoney(data.kpis.totalSpend, currency),
      icon: Wallet,
      iconTone: "bg-[#14213D]/10 text-[#14213D]",
    },
    {
      label: "PO Aktif (Terbit)",
      value: `${data.kpis.activePoCount} PO`,
      sub: `Pengiriman hari ini: ${data.kpis.deliveriesToday}`,
      icon: FileText,
      iconTone: "bg-blue-50 text-blue-700",
    },
    {
      label: `Nilai Outstanding (${currency})`,
      value: formatCompactCurrency(data.kpis.outstandingValue, currency),
      sub: `${data.kpis.outstandingUnits.toLocaleString("id-ID")} unit belum diterima`,
      icon: AlertCircle,
      iconTone: "bg-amber-50 text-amber-700",
    },
    {
      label: "PR Menunggu PO",
      value: `${data.kpis.prWaitingPoCount} PR`,
      sub: "Status Approved / Partial PO",
      icon: ClipboardList,
      iconTone: "bg-orange-50 text-[#D97706]",
    },
    {
      label: "Realisasi Selesai",
      value: `${data.kpis.completionRate}%`,
      sub: "PO berstatus Received / Closed",
      icon: CheckCircle2,
      iconTone: "bg-emerald-50 text-emerald-700",
    },
  ];

  const sortedSuppliers = [...data.supplierRanking].sort((a, b) =>
    supplierMetric === "amount" ? b.totalAmount - a.totalAmount : b.poCount - a.poCount,
  );

  const maxTopItemSpend = Math.max(...data.topItemsBySpend.map((i) => i.totalAmount), 1);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((kpi) => (
          <Card key={kpi.label} bodyClassName="!p-4">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${kpi.iconTone}`}
              >
                <kpi.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-0.5 truncate text-lg font-extrabold text-[#14213D]">
                  {kpi.value}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{kpi.sub}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Row 1: Tren Pembelian (7 cols) + Pembelian ke Supplier (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7" bodyClassName="!p-5">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#14213D]/10 text-[#14213D]">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Tren Pembelian</h2>
                <p className="text-xs text-slate-500">
                  Nilai PO terbit dan jumlah PO sesuai rentang waktu terpilih
                </p>
              </div>
            </div>
          </div>

          {data.spendTrend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
              Belum ada data PO aktif pada filter ini
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.spendTrend}
                  margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14213D" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#14213D" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as {
                        label: string;
                        totalAmount: number;
                        poCount: number;
                      };
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <div className="font-bold text-slate-900">{pt.label}</div>
                          <div className="mt-1 text-slate-700">
                            Total: <span className="font-semibold">{formatMoney(pt.totalAmount, currency)}</span>
                          </div>
                          <div className="text-slate-500">Jumlah PO: {pt.poCount} PO</div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalAmount"
                    stroke="#14213D"
                    strokeWidth={2.5}
                    fill="url(#spendFill)"
                    activeDot={{ r: 5, fill: "#D97706", stroke: "#FFFFFF", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5" bodyClassName="!p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pembelian ke Supplier</h2>
              <p className="text-xs text-slate-500">
                Klik batang supplier untuk cross-filter dashboard
              </p>
            </div>
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
              role="group"
              aria-label="Satuan peringkat supplier"
            >
              <button
                type="button"
                onClick={() => setSupplierMetric("amount")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  supplierMetric === "amount"
                    ? "bg-[#14213D] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Nilai (Rp)
              </button>
              <button
                type="button"
                onClick={() => setSupplierMetric("count")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  supplierMetric === "count"
                    ? "bg-[#14213D] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Jumlah PO
              </button>
            </div>
          </div>

          {sortedSuppliers.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
              Belum ada transaksi supplier pada filter ini
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sortedSuppliers.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) =>
                      supplierMetric === "amount"
                        ? formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")
                        : `${v}`
                    }
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={125}
                    tickFormatter={(val) => truncateLabel(String(val), 17)}
                    tick={{ fontSize: 11, fill: "#334155" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "#F1F5F9" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const sup = payload[0].payload as (typeof sortedSuppliers)[number];
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <div className="font-bold text-slate-900">{sup.name}</div>
                          <div className="mt-1 text-slate-700">
                            Belanja: <span className="font-semibold">{formatMoney(sup.totalAmount, currency)}</span>
                          </div>
                          <div className="text-slate-600">
                            PO: {sup.poCount} ({sup.sharePercent}%)
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-[#D97706]">
                            Klik untuk filter supplier ini
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey={supplierMetric === "amount" ? "totalAmount" : "poCount"}
                    radius={[0, 6, 6, 0]}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      const sup = entry as unknown as { supplierId?: string };
                      if (sup?.supplierId) onToggleSupplier(sup.supplierId);
                    }}
                  >
                    {sortedSuppliers.slice(0, 8).map((entry) => {
                      const isSelected = activeSupplierId === entry.supplierId;
                      return (
                        <Cell
                          key={entry.supplierId}
                          fill={isSelected ? "#D97706" : "#14213D"}
                          opacity={activeSupplierId && !isSelected ? 0.35 : 1}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Row 2: Belanja per Departemen (6 cols) + Top 10 Barang (6 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6" bodyClassName="!p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">Belanja per Departemen</h2>
            <p className="text-xs text-slate-500">
              Klik batang departemen untuk cross-filter seluruh grafik
            </p>
          </div>

          {data.departmentSpend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
              Belum ada data departemen pada filter ini
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.departmentSpend.slice(0, 10)}
                  margin={{ top: 8, right: 12, left: 4, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="department"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={55}
                    tickFormatter={(val) => truncateLabel(String(val), 15)}
                    tick={{ fontSize: 11, fill: "#334155" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ fill: "#F1F5F9" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const dept = payload[0].payload as (typeof data.departmentSpend)[number];
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                          <div className="font-bold text-slate-900">{dept.department}</div>
                          <div className="mt-1 text-slate-700">
                            Total: <span className="font-semibold">{formatMoney(dept.totalAmount, currency)}</span>
                          </div>
                          <div className="text-slate-600">
                            PO: {dept.poCount} ({dept.sharePercent}%)
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="totalAmount"
                    radius={[6, 6, 0, 0]}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      const dept = entry as unknown as { department?: string };
                      if (dept?.department) onToggleDepartment(dept.department);
                    }}
                  >
                    {data.departmentSpend.slice(0, 10).map((entry) => {
                      const isSelected = activeDepartment === entry.department;
                      return (
                        <Cell
                          key={entry.department}
                          fill={isSelected ? "#D97706" : "#2563EB"}
                          opacity={activeDepartment && !isSelected ? 0.35 : 1}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6" bodyClassName="!p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Top 10 Barang (Pareto Belanja)
            </h2>
            <p className="text-xs text-slate-500">
              Klik nama barang untuk melihat grafik kenaikan harganya
            </p>
          </div>

          {data.topItemsBySpend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
              Belum ada pembelian barang pada filter ini
            </div>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {data.topItemsBySpend.map((item, idx) => {
                const widthPct = Math.max(4, Math.round((item.totalAmount / maxTopItemSpend) * 100));
                return (
                  <button
                    key={item.itemId}
                    type="button"
                    onClick={() => onInspectItemPrice(item.itemId)}
                    className="group w-full cursor-pointer rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 text-left transition-colors hover:border-[#D97706]/50 hover:bg-amber-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14213D]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 font-bold text-slate-400">#{idx + 1}</span>
                        <span className="font-semibold text-slate-900 group-hover:text-[#14213D]">
                          {item.name}
                        </span>
                        <span className="ml-1.5 text-[11px] text-slate-400">({item.code})</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 font-bold text-[#14213D]">
                        <span>{formatCompactCurrency(item.totalAmount, currency)}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#D97706]" aria-hidden="true" />
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#14213D] transition-all group-hover:bg-[#D97706]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Qty: {item.totalQty.toLocaleString("id-ID")} {item.unit || ""} ({item.poCount} PO)
                      </span>
                      <span>Rata-rata: {formatMoney(item.avgUnitPrice, currency)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Row 3: Operasional (PO Terbaru & Outstanding Items) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card bodyClassName="!p-0">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">PO Terbaru (Filter Aktif)</h2>
              <p className="text-xs text-slate-500">
                Pengiriman terjadwal hari ini: {data.kpis.deliveriesToday}
              </p>
            </div>
            <Link
              href="/purchasing/purchase-orders"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Semua PO
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.operational.recentPOs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada PO pada filter yang dipilih
              </div>
            ) : (
              data.operational.recentPOs.map((po) => (
                <Link
                  key={po.id}
                  href={`/purchasing/purchase-orders/${po.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {po.poNumber}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {po.supplierName} : {po.department} : {formatDateOnly(po.poDate)}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge color={statusColor(po.status)}>
                      {PO_STATUS_LABEL[po.status] || po.status}
                    </Badge>
                    <span className="text-xs font-semibold text-slate-700">
                      {formatMoney(po.totalAmount, po.currency)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card bodyClassName="!p-0">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">Item Outstanding Terbesar</h2>
            <p className="text-xs text-slate-500">
              Barang pada PO aktif yang belum diterima lengkap oleh gudang
            </p>
          </div>
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {data.operational.outstandingItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada item outstanding pada filter ini
              </div>
            ) : (
              data.operational.outstandingItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/purchasing/purchase-orders/${item.poId}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {item.itemName}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {item.poNumber} : {item.supplierName}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-bold text-amber-700">
                      Sisa {item.remainingQty.toLocaleString("id-ID")} /{" "}
                      {item.qty.toLocaleString("id-ID")} {item.unit || ""}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatMoney(item.remainingValue, currency)}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
