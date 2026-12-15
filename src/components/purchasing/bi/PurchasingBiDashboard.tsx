"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Filter,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import { OverviewSpendTab } from "@/components/purchasing/bi/OverviewSpendTab";
import { PriceAnalysisTab } from "@/components/purchasing/bi/PriceAnalysisTab";
import { SupplierPipelineTab } from "@/components/purchasing/bi/SupplierPipelineTab";
import { AuditMatrixTab } from "@/components/purchasing/bi/AuditMatrixTab";
import type {
  CurrencyCode,
  DatePreset,
  PurchasingAnalyticsFilters,
  PurchasingAnalyticsResponse,
} from "@/lib/purchasing-analytics-types";

type ActiveTab = "overview" | "prices" | "pipeline" | "audit";

const PRESET_OPTIONS: { key: Exclude<DatePreset, "custom">; label: string }[] = [
  { key: "30d", label: "30D" },
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" },
  { key: "all", label: "All" },
];

const DEFAULT_FILTERS: PurchasingAnalyticsFilters = {
  preset: "6m",
  from: "",
  to: "",
  supplierId: "",
  department: "",
  itemId: "",
  currency: "IDR",
  year: "",
};

function buildQueryString(f: PurchasingAnalyticsFilters): string {
  const sp = new URLSearchParams();
  sp.set("preset", f.preset);
  sp.set("currency", f.currency);
  if (f.year) sp.set("year", f.year);
  if (f.preset === "custom") {
    if (f.from) sp.set("from", f.from);
    if (f.to) sp.set("to", f.to);
  }
  if (f.supplierId) sp.set("supplierId", f.supplierId);
  if (f.department) sp.set("department", f.department);
  if (f.itemId) sp.set("itemId", f.itemId);
  return sp.toString();
}

export function PurchasingBiDashboard({
  initialData,
}: {
  initialData: PurchasingAnalyticsResponse;
}) {
  const [data, setData] = useState<PurchasingAnalyticsResponse>(initialData);
  const [filters, setFilters] = useState<PurchasingAnalyticsFilters>(DEFAULT_FILTERS);
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isInitialMount = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  const fetchAnalytics = useCallback(async (nextFilters: PurchasingAnalyticsFilters) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = buildQueryString(nextFilters);
      const res = await fetch(`/api/purchasing/analytics?${qs}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to load purchasing analytics data");
      }
      const json = (await res.json()) as PurchasingAnalyticsResponse;
      setData(json);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMsg(
        err instanceof Error ? err.message : "An error occurred while loading data",
      );
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    fetchAnalytics(filters);
  }, [filters, fetchAnalytics]);

  const activeSupplierName = filters.supplierId
    ? data.meta.suppliers.find((s) => s.id === filters.supplierId)?.name ||
      filters.supplierId
    : "";

  const hasNonDefaultFilter =
    filters.preset !== "6m" ||
    filters.currency !== "IDR" ||
    Boolean(filters.supplierId) ||
    Boolean(filters.department) ||
    Boolean(filters.itemId);

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const handleToggleSupplier = (supplierId: string) => {
    setFilters((prev) => ({
      ...prev,
      supplierId: prev.supplierId === supplierId ? "" : supplierId,
    }));
  };

  const handleToggleDepartment = (department: string) => {
    setFilters((prev) => ({
      ...prev,
      department: prev.department === department ? "" : department,
    }));
  };

  const handleInspectItemPrice = (itemId: string) => {
    setFilters((prev) => ({ ...prev, itemId }));
    setActiveTab("prices");
  };

  const handleExportExcel = () => {
    const qs = buildQueryString(filters);
    window.location.href = `/api/purchasing/analytics/export?${qs}`;
  };

  const fromInputVal =
    filters.preset === "custom" ? filters.from : data.meta.resolvedRange.from || "";
  const toInputVal =
    filters.preset === "custom" ? filters.to : data.meta.resolvedRange.to || "";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card text-card-foreground p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-foreground">
              Purchasing Analytics Dashboard
            </h1>
            {loading && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Updating...
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Analyze supplier spend, item price trends, and active PO delivery performance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
          >
            <Download className="h-4 w-4 text-amber-500 dark:text-amber-600" aria-hidden="true" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Global Slicer Bar (Power BI Style) */}
      <section
        aria-label="Global Dashboard Filters"
        className="rounded-xl border border-border bg-card text-card-foreground p-4 shadow-sm"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          {/* Date Presets + Custom Range */}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <Filter className="h-3 w-3" aria-hidden="true" />
                Date Range
              </span>
              <div
                className="inline-flex rounded-lg border border-border bg-muted p-0.5"
                role="group"
                aria-label="Date range presets"
              >
                {PRESET_OPTIONS.map((opt) => {
                  const isActive = filters.preset === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          preset: opt.key,
                          from: "",
                          to: "",
                        }))
                      }
                      className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div>
                <label
                  htmlFor="bi-date-from"
                  className="mb-1 block text-[11px] font-semibold text-muted-foreground"
                >
                  From Date
                </label>
                <input
                  id="bi-date-from"
                  type="date"
                  value={fromInputVal}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      preset: "custom",
                      from: e.target.value,
                      to: prev.preset === "custom" ? prev.to : data.meta.resolvedRange.to || "",
                    }))
                  }
                  className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="bi-date-to"
                  className="mb-1 block text-[11px] font-semibold text-muted-foreground"
                >
                  To Date
                </label>
                <input
                  id="bi-date-to"
                  type="date"
                  value={toInputVal}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      preset: "custom",
                      from: prev.preset === "custom" ? prev.from : data.meta.resolvedRange.from || "",
                      to: e.target.value,
                    }))
                  }
                  className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Currency, Supplier & Department Slicers */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex xl:items-end xl:gap-3">
            <div>
              <span className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                Currency
              </span>
              <div
                className="inline-flex rounded-lg border border-border bg-muted p-0.5"
                role="group"
                aria-label="Currency filter"
              >
                {(["IDR", "JPY", "USD"] as CurrencyCode[]).map((curr) => {
                  const isActive = filters.currency === curr;
                  return (
                    <button
                      key={curr}
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          currency: curr,
                        }))
                      }
                      className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        isActive
                          ? "bg-[#D97706] text-white shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {curr}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="min-w-44">
              <label
                htmlFor="bi-supplier-select"
                className="mb-1 block text-[11px] font-semibold text-muted-foreground"
              >
                Supplier
              </label>
              <select
                id="bi-supplier-select"
                value={filters.supplierId}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, supplierId: e.target.value }))
                }
                className="w-full cursor-pointer rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
              >
                <option value="">All Suppliers ({data.meta.suppliers.length})</option>
                {data.meta.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-44">
              <label
                htmlFor="bi-dept-select"
                className="mb-1 block text-[11px] font-semibold text-muted-foreground"
              >
                Department
              </label>
              <select
                id="bi-dept-select"
                value={filters.department}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, department: e.target.value }))
                }
                className="w-full cursor-pointer rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
              >
                <option value="">All Departments ({data.meta.departments.length})</option>
                {data.meta.departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {hasNonDefaultFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground transition-colors hover:bg-accent"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Active Cross-Filter Chips */}
        {(activeSupplierName || filters.department) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-2.5 text-xs">
            <span className="font-medium text-muted-foreground">Active Filters:</span>
            {activeSupplierName && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, supplierId: "" }))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
              >
                Supplier: {activeSupplierName}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {filters.department && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, department: "" }))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-0.5 font-semibold text-blue-800 dark:text-blue-300 hover:bg-blue-500/25"
              >
                Dept: {filters.department}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Error State Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchAnalytics(filters)}
            className="cursor-pointer rounded-md bg-destructive px-3 py-1 font-semibold text-white hover:bg-destructive/90"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Power BI Multi-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Purchasing Analytics Categories"
        className="flex flex-wrap gap-2 border-b border-border pb-2"
      >
        {(
          [
            { id: "overview", label: "Overview & Spend" },
            { id: "prices", label: "Item Price Analysis" },
            { id: "pipeline", label: "Supplier Performance & Pipeline" },
            { id: "audit", label: "12-Month Summary & PO Audit" },
          ] as const
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                isSelected
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-card text-muted-foreground border border-border hover:bg-accent hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className={loading ? "opacity-75 transition-opacity" : "transition-opacity"}>
        {activeTab === "overview" && (
          <OverviewSpendTab
            data={data}
            activeSupplierId={filters.supplierId}
            activeDepartment={filters.department}
            onToggleSupplier={handleToggleSupplier}
            onToggleDepartment={handleToggleDepartment}
            onInspectItemPrice={handleInspectItemPrice}
          />
        )}

        {activeTab === "prices" && (
          <PriceAnalysisTab
            data={data}
            selectedItemId={filters.itemId}
            onSelectItem={(itemId) => setFilters((prev) => ({ ...prev, itemId }))}
          />
        )}

        {activeTab === "pipeline" && <SupplierPipelineTab data={data} />}

        {activeTab === "audit" && (
          <AuditMatrixTab
            data={data}
            selectedYear={filters.year}
            onChangeYear={(year) => setFilters((prev) => ({ ...prev, year }))}
            onSelectSupplier={(supplierId) => {
              const row = data.auditMatrix.rows.find((r) => r.supplierId === supplierId);
              setFilters((prev) => ({
                ...prev,
                supplierId,
                currency: row?.currency || prev.currency,
                preset: "1y",
              }));
              setActiveTab("overview");
            }}
          />
        )}
      </div>
    </div>
  );
}
