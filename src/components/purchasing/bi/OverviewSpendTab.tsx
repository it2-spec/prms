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
  formatCompactCurrency,
  formatDateOnly,
  formatMoney,
} from "@/lib/format";
import type { PurchasingAnalyticsResponse } from "@/lib/purchasing-analytics-types";

const PO_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Sent to Supplier",
  WAITING_DELIVERY: "Waiting Delivery",
  PARTIALLY_DELIVERED: "Partially Delivered",
  WAITING_RECEIVING: "Waiting Receiving",
  PARTIALLY_RECEIVED: "Partially Received",
  RECEIVED: "Fully Received",
  CLOSED: "Closed",
  REVISED: "Revised",
  CANCELLED: "Cancelled",
};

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
      label: `Total PO Spend (${currency})`,
      value: formatCompactCurrency(data.kpis.totalSpend, currency),
      sub: formatMoney(data.kpis.totalSpend, currency),
      icon: Wallet,
      iconTone: "bg-primary/10 text-primary",
    },
    {
      label: "Active POs (Issued)",
      value: `${data.kpis.activePoCount} POs`,
      sub: `Scheduled deliveries today: ${data.kpis.deliveriesToday}`,
      icon: FileText,
      iconTone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    },
    {
      label: `Outstanding Value (${currency})`,
      value: formatCompactCurrency(data.kpis.outstandingValue, currency),
      sub: `${data.kpis.outstandingUnits.toLocaleString("id-ID")} units pending receipt`,
      icon: AlertCircle,
      iconTone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
    {
      label: "PRs Awaiting PO",
      value: `${data.kpis.prWaitingPoCount} PRs`,
      sub: "Approved / Partial PO status",
      icon: ClipboardList,
      iconTone: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
    },
    {
      label: "Fulfillment Rate",
      value: `${data.kpis.completionRate}%`,
      sub: "POs Received / Closed",
      icon: CheckCircle2,
      iconTone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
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
                <p className="truncate text-xs font-medium text-muted-foreground">{kpi.label}</p>
                <p className="mt-0.5 truncate text-lg font-extrabold text-foreground">
                  {kpi.value}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{kpi.sub}</p>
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
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-foreground">Purchasing Spend Trend</h2>
                <p className="text-xs text-muted-foreground">
                  Issued PO value and count for the selected date range
                </p>
              </div>
            </div>
          </div>

          {data.spendTrend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              No active PO data for this filter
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
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--border)", strokeDasharray: "4 4" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as {
                        label: string;
                        totalAmount: number;
                        poCount: number;
                      };
                      return (
                        <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                          <div className="font-bold text-foreground">{pt.label}</div>
                          <div className="mt-1 text-foreground/90">
                            Total: <span className="font-semibold">{formatMoney(pt.totalAmount, currency)}</span>
                          </div>
                          <div className="text-muted-foreground">PO Count: {pt.poCount} POs</div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalAmount"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fill="url(#spendFill)"
                    activeDot={{ r: 5, fill: "var(--primary)", stroke: "var(--background)", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5" bodyClassName="!p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">Spend by Supplier</h2>
              <p className="text-xs text-muted-foreground">
                Click a supplier bar to cross-filter the dashboard
              </p>
            </div>
            <div
              className="inline-flex rounded-lg border border-border bg-muted p-0.5 text-xs"
              role="group"
              aria-label="Supplier ranking metric"
            >
              <button
                type="button"
                onClick={() => setSupplierMetric("amount")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  supplierMetric === "amount"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Value (Rp)
              </button>
              <button
                type="button"
                onClick={() => setSupplierMetric("count")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  supplierMetric === "count"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                PO Count
              </button>
            </div>
          </div>

          {sortedSuppliers.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              No supplier transactions for this filter
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sortedSuppliers.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) =>
                      supplierMetric === "amount"
                        ? formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")
                        : `${v}`
                    }
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="code"
                    width={76}
                    tickFormatter={(val) => String(val || "-")}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const sup = payload[0].payload as (typeof sortedSuppliers)[number];
                      return (
                        <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                          <div className="font-bold text-foreground">
                            {sup.name} ({sup.code})
                          </div>
                          <div className="mt-1 text-foreground/90">
                            Spend: <span className="font-semibold">{formatMoney(sup.totalAmount, currency)}</span>
                          </div>
                          <div className="text-muted-foreground">
                            POs: {sup.poCount} ({sup.sharePercent}%)
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            Click to filter by this supplier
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
                          fill={isSelected ? "#f59e0b" : "var(--primary)"}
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
            <h2 className="text-base font-bold text-foreground">Spend by Department</h2>
            <p className="text-xs text-muted-foreground">
              Click a department bar to cross-filter all charts
            </p>
          </div>

          {data.departmentSpend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              No department data for this filter
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.departmentSpend.slice(0, 10)}
                  margin={{ top: 8, right: 12, left: 4, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="department"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={55}
                    tickFormatter={(val) => truncateLabel(String(val), 15)}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(Number(v), currency).replace(/^(Rp |¥ )/, "")}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const dept = payload[0].payload as (typeof data.departmentSpend)[number];
                      return (
                        <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                          <div className="font-bold text-foreground">{dept.department}</div>
                          <div className="mt-1 text-foreground/90">
                            Total: <span className="font-semibold">{formatMoney(dept.totalAmount, currency)}</span>
                          </div>
                          <div className="text-muted-foreground">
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
                          fill={isSelected ? "#f59e0b" : "#3b82f6"}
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
            <h2 className="text-base font-bold text-foreground">
              Top 10 Items (Spend Pareto)
            </h2>
            <p className="text-xs text-muted-foreground">
              Click an item name to view its price trend chart
            </p>
          </div>

          {data.topItemsBySpend.length === 0 ? (
            <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
              No item purchases for this filter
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
                    className="group w-full cursor-pointer rounded-lg border border-border bg-muted/40 p-2.5 text-left transition-colors hover:border-amber-500/50 hover:bg-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 font-bold text-muted-foreground">#{idx + 1}</span>
                        <span className="font-semibold text-foreground">
                          {item.name}
                        </span>
                        <span className="ml-1.5 text-[11px] text-muted-foreground">({item.code})</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 font-bold text-foreground">
                        <span>{formatCompactCurrency(item.totalAmount, currency)}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-amber-500" aria-hidden="true" />
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all group-hover:bg-amber-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        Qty: {item.totalQty.toLocaleString("id-ID")} {item.unit || ""} ({item.poCount} PO)
                      </span>
                      <span>Average: {formatMoney(item.avgUnitPrice, currency)}</span>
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
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-foreground">Recent POs (Active Filter)</h2>
              <p className="text-xs text-muted-foreground">
                Scheduled deliveries today: {data.kpis.deliveriesToday}
              </p>
            </div>
            <Link
              href="/purchasing/purchase-orders"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              All POs
            </Link>
          </div>
          <div className="divide-y divide-border">
            {data.operational.recentPOs.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No POs match the selected filter
              </div>
            ) : (
              data.operational.recentPOs.map((po) => (
                <Link
                  key={po.id}
                  href={`/purchasing/purchase-orders/${po.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {po.poNumber}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {po.supplierName} : {po.department} : {formatDateOnly(po.poDate)}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge color={statusColor(po.status)}>
                      {PO_STATUS_LABELS[po.status] || po.status}
                    </Badge>
                    <span className="text-xs font-semibold text-foreground/80">
                      {formatMoney(po.totalAmount, po.currency)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card bodyClassName="!p-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-base font-bold text-foreground">Largest Outstanding Items</h2>
            <p className="text-xs text-muted-foreground">
              Items on active POs not yet fully received by the warehouse
            </p>
          </div>
          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {data.operational.outstandingItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No outstanding items for this filter
              </div>
            ) : (
              data.operational.outstandingItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/purchasing/purchase-orders/${item.poId}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {item.itemName}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {item.poNumber} : {item.supplierName}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      Remaining {item.remainingQty.toLocaleString("id-ID")} /{" "}
                      {item.qty.toLocaleString("id-ID")} {item.unit || ""}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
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
