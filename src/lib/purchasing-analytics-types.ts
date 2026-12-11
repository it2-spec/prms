export type DatePreset = "30d" | "3m" | "6m" | "1y" | "all" | "custom";
export type CurrencyCode = "IDR" | "JPY" | "USD";

export interface PurchasingAnalyticsFilters {
  preset: DatePreset;
  from: string;
  to: string;
  supplierId: string;
  department: string;
  itemId: string;
  currency: CurrencyCode;
  year: string;
}

export interface AnalyticsMetaSupplier {
  id: string;
  code: string;
  name: string;
}

export interface AnalyticsMetaItem {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  poCount: number;
}

export interface SpendTrendPoint {
  key: string;
  label: string;
  totalAmount: number;
  poCount: number;
}

export interface SupplierRankingItem {
  supplierId: string;
  code: string;
  name: string;
  totalAmount: number;
  poCount: number;
  sharePercent: number;
}

export interface DepartmentSpendItem {
  department: string;
  totalAmount: number;
  poCount: number;
  sharePercent: number;
}

export interface TopSpendItem {
  itemId: string;
  code: string;
  name: string;
  unit: string | null;
  totalAmount: number;
  totalQty: number;
  poCount: number;
  avgUnitPrice: number;
}

export interface PriceAlertItem {
  itemId: string;
  code: string;
  name: string;
  unit: string | null;
  currency: "IDR" | "JPY" | "USD";
  firstPrice: number;
  latestPrice: number;
  deltaAmount: number;
  deltaPercent: number;
  firstDate: string;
  latestDate: string;
  pointCount: number;
  supplierCount: number;
}

export interface SelectedItemSupplierSeries {
  key: string;
  id: string;
  name: string;
  color: string;
}

export interface SelectedItemPriceTrend {
  item: {
    id: string;
    code: string;
    name: string;
    unit: string | null;
    currency: "IDR" | "JPY" | "USD";
  } | null;
  summary: {
    startPrice: number;
    endPrice: number;
    minPrice: number;
    maxPrice: number;
    changeAmount: number;
    changePercent: number;
    pointCount: number;
  } | null;
  suppliers: SelectedItemSupplierSeries[];
  points: Array<Record<string, string | number | null>>;
}

export interface SupplierPerformanceItem {
  supplierId: string;
  code: string;
  name: string;
  poCount: number;
  evaluatedCount: number;
  onTimeCount: number;
  otdRate: number | null;
  avgLeadTimeDays: number | null;
}

export interface PoStatusBreakdown {
  key: string;
  label: string;
  count: number;
  totalAmount: number;
  color: string;
}

export interface PrPipelineStage {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface OperationalRecentPo {
  id: string;
  poNumber: string;
  poDate: string;
  supplierName: string;
  department: string;
  status: string;
  totalAmount: number;
  currency: "IDR" | "JPY" | "USD";
}

export interface OperationalOutstandingItem {
  id: string;
  poId: string;
  poNumber: string;
  poDate: string;
  supplierName: string;
  itemName: string;
  qty: number;
  receivedQty: number;
  remainingQty: number;
  unit: string | null;
  remainingValue: number;
}

export interface AuditMatrixMonthCell {
  month: number; // 1..12
  poCount: number;
  totalAmount: number;
}

export interface AuditMatrixRow {
  supplierId: string;
  code: string;
  name: string;
  currency: CurrencyCode;
  months: AuditMatrixMonthCell[];
  totalPoCount: number;
  totalAmount: number;
}

export interface PurchasingAnalyticsResponse {
  meta: {
    suppliers: AnalyticsMetaSupplier[];
    departments: string[];
    items: AnalyticsMetaItem[];
    availableCurrencies: CurrencyCode[];
    activeCurrency: CurrencyCode;
    resolvedRange: {
      from: string | null;
      to: string | null;
    };
  };
  kpis: {
    totalSpend: number;
    activePoCount: number;
    outstandingValue: number;
    outstandingUnits: number;
    prWaitingPoCount: number;
    deliveriesToday: number;
    completionRate: number;
    avgPriceChangePct: number | null;
  };
  spendTrend: SpendTrendPoint[];
  supplierRanking: SupplierRankingItem[];
  departmentSpend: DepartmentSpendItem[];
  topItemsBySpend: TopSpendItem[];
  priceAlerts: PriceAlertItem[];
  selectedItemPriceTrend: SelectedItemPriceTrend;
  supplierPerformance: SupplierPerformanceItem[];
  fulfillment: {
    poStatus: PoStatusBreakdown[];
    prPipeline: PrPipelineStage[];
  };
  operational: {
    recentPOs: OperationalRecentPo[];
    outstandingItems: OperationalOutstandingItem[];
  };
  auditMatrix: {
    year: number;
    availableYears: number[];
    rows: AuditMatrixRow[];
    sequenceAudit: {
      totalInYear: number;
      minSeq: number | null;
      maxSeq: number | null;
      totalMissingCount: number;
      missingPoNumbers: { sequence: number; formatted: string }[];
    };
  };
}
