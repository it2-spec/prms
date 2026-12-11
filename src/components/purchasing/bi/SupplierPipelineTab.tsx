"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import type { PurchasingAnalyticsResponse } from "@/lib/purchasing-analytics-types";

interface SupplierPipelineTabProps {
  data: PurchasingAnalyticsResponse;
}

function truncateText(s: string, max = 16): string {
  if (!s) return "-";
  return s.length > max ? `${s.slice(0, max - 1)}...` : s;
}

export function SupplierPipelineTab({ data }: SupplierPipelineTabProps) {
  const { poStatus, prPipeline } = data.fulfillment;
  const currency = data.meta.activeCurrency || "IDR";
  const totalPoStatusCount = poStatus.reduce((sum, s) => sum + s.count, 0);
  const otdChartRows = data.supplierPerformance.filter((s) => s.otdRate !== null);

  return (
    <div className="space-y-6">
      {/* Row 1: Status Realisasi PO (Donut) + Pipeline PR -> PO -> Receiving */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5" bodyClassName="!p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">Status Realisasi PO</h2>
            <p className="text-xs text-slate-500">
              Proporsi penyelesaian PO aktif (tidak termasuk Draft dan Cancelled)
            </p>
          </div>

          {totalPoStatusCount === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
              Belum ada PO aktif pada filter ini
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={poStatus.filter((s) => s.count > 0)}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {poStatus
                        .filter((s) => s.count > 0)
                        .map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload as (typeof poStatus)[number];
                        const pct =
                          totalPoStatusCount > 0
                            ? Math.round((item.count / totalPoStatusCount) * 100)
                            : 0;
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                            <div className="font-bold text-slate-900">{item.label}</div>
                            <div className="mt-1 text-slate-700">
                              {item.count} PO ({pct}%)
                            </div>
                            <div className="text-slate-500">
                              {formatMoney(item.totalAmount, currency)}
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {poStatus.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-slate-700">
                        {item.label}
                      </span>
                    </div>
                    <span className="ml-2 shrink-0 font-bold text-slate-900">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7" bodyClassName="!p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Pipeline PR ke PO & Receiving
            </h2>
            <p className="text-xs text-slate-500">
              Distribusi status Purchase Request pada rentang waktu terpilih
            </p>
          </div>

          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={prPipeline}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={150}
                  tick={{ fontSize: 11, fill: "#334155" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F1F5F9" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const st = payload[0].payload as (typeof prPipeline)[number];
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                        <div className="font-bold text-slate-900">{st.label}</div>
                        <div className="mt-0.5 text-slate-700">Jumlah: {st.count} PR</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {prPipeline.map((stage) => (
                    <Cell key={stage.key} fill={stage.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Row 2: Performa Supplier (OTD % & Lead Time) */}
      <Card bodyClassName="!p-0">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Performa Supplier: On-Time Delivery (OTD %) & Lead Time
          </h2>
          <p className="text-xs text-slate-500">
            Dihitung dari tanggal PO hingga barang diterima gudang (atau tanggal kirim) terhadap target Expected Delivery
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
          <div className="lg:col-span-5">
            {otdChartRows.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-xs text-slate-400">
                Belum ada PO dengan tanggal Expected Delivery dan data Receiving/Delivery untuk menghitung OTD %.
              </div>
            ) : (
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={otdChartRows.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: "#64748B" }}
                      axisLine={{ stroke: "#CBD5E1" }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      tickFormatter={(v) => truncateText(String(v), 16)}
                      tick={{ fontSize: 11, fill: "#334155" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "#F1F5F9" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const s = payload[0].payload as (typeof otdChartRows)[number];
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                            <div className="font-bold text-slate-900">{s.name}</div>
                            <div className="mt-1 text-slate-700">
                              OTD: <span className="font-bold">{s.otdRate}%</span> ({s.onTimeCount}/
                              {s.evaluatedCount} PO)
                            </div>
                            <div className="text-slate-500">
                              Rata-rata Lead Time:{" "}
                              {s.avgLeadTimeDays !== null ? `${s.avgLeadTimeDays} hari` : "-"}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="otdRate" radius={[0, 6, 6, 0]}>
                      {otdChartRows.slice(0, 8).map((s) => (
                        <Cell
                          key={s.supplierId}
                          fill={
                            (s.otdRate ?? 0) >= 85
                              ? "#059669"
                              : (s.otdRate ?? 0) >= 60
                              ? "#D97706"
                              : "#DC2626"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="overflow-x-auto lg:col-span-7">
            {data.supplierPerformance.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-400">
                Belum ada data supplier pada rentang ini
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs text-slate-700">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Supplier</th>
                    <th className="px-3 py-2.5 text-center">PO</th>
                    <th className="px-3 py-2.5 text-center">Terevaluasi</th>
                    <th className="px-3 py-2.5 text-right">OTD (%)</th>
                    <th className="px-3 py-2.5 text-right">Lead Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.supplierPerformance.map((sup) => (
                    <tr key={sup.supplierId} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{sup.name}</div>
                        <div className="text-[11px] text-slate-400">{sup.code}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-medium">{sup.poCount}</td>
                      <td className="px-3 py-2.5 text-center text-slate-500">
                        {sup.evaluatedCount > 0
                          ? `${sup.onTimeCount}/${sup.evaluatedCount}`
                          : "-"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        {sup.otdRate !== null ? (
                          <span
                            className={
                              sup.otdRate >= 85
                                ? "text-emerald-700"
                                : sup.otdRate >= 60
                                ? "text-amber-700"
                                : "text-red-700"
                            }
                          >
                            {sup.otdRate}%
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-slate-700">
                        {sup.avgLeadTimeDays !== null ? `${sup.avgLeadTimeDays} hari` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
