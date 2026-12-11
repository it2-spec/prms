import "server-only";
import { prisma } from "@/lib/prisma";
import { normalizeDepartment, resolvePoCurrency } from "@/lib/format";
import type {
  AuditMatrixRow,
  CurrencyCode,
  DatePreset,
  DepartmentSpendItem,
  OperationalOutstandingItem,
  OperationalRecentPo,
  PoStatusBreakdown,
  PriceAlertItem,
  PrPipelineStage,
  PurchasingAnalyticsResponse,
  SelectedItemPriceTrend,
  SpendTrendPoint,
  SupplierPerformanceItem,
  SupplierRankingItem,
  TopSpendItem,
} from "@/lib/purchasing-analytics-types";

const SUPPLIER_LINE_COLORS = [
  "#14213D",
  "#D97706",
  "#2563EB",
  "#059669",
  "#7C3AED",
  "#DC2626",
  "#0891B2",
];

const MS_PER_DAY = 86_400_000;

export interface AnalyticsQueryParams {
  preset?: string | null;
  from?: string | null;
  to?: string | null;
  supplierId?: string | null;
  department?: string | null;
  itemId?: string | null;
  currency?: string | null;
  year?: string | null;
}

function toIsoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateParam(val?: string | null, endOfDay = false): Date | null {
  if (!val) return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return null;
  if (endOfDay) {
    parsed.setHours(23, 59, 59, 999);
  } else {
    parsed.setHours(0, 0, 0, 0);
  }
  return parsed;
}

export function resolveDateRange(
  presetRaw?: string | null,
  fromRaw?: string | null,
  toRaw?: string | null,
): { preset: DatePreset; fromDate: Date | null; toDate: Date | null } {
  const validPresets: DatePreset[] = ["30d", "3m", "6m", "1y", "all", "custom"];
  const preset: DatePreset = validPresets.includes(presetRaw as DatePreset)
    ? (presetRaw as DatePreset)
    : "6m";

  const now = new Date();
  const endToday = new Date(now);
  endToday.setHours(23, 59, 59, 999);

  if (preset === "all") {
    return { preset, fromDate: null, toDate: null };
  }

  if (preset === "custom") {
    const f = parseDateParam(fromRaw, false);
    const t = parseDateParam(toRaw, true);
    if (f && t && f > t) {
      return { preset, fromDate: t, toDate: f };
    }
    return { preset, fromDate: f, toDate: t };
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (preset === "30d") {
    start.setDate(start.getDate() - 29);
  } else if (preset === "3m") {
    start.setMonth(start.getMonth() - 3);
  } else if (preset === "6m") {
    start.setMonth(start.getMonth() - 6);
  } else if (preset === "1y") {
    start.setFullYear(start.getFullYear() - 1);
  }

  return { preset, fromDate: start, toDate: endToday };
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

function getBucketInfo(
  date: Date,
  useWeekly: boolean,
): { key: string; label: string } {
  if (useWeekly) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diffToMonday);
    const key = toIsoDateOnly(d);
    const label = d.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
    });
    return { key, label: `Mg ${label}` };
  }

  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthName = date.toLocaleDateString("id-ID", { month: "short" });
  const label = `${monthName} ${String(date.getFullYear()).slice(-2)}`;
  return { key, label };
}

function resolvePoDepartment(
  poDept: string | null | undefined,
  prDept: string | null | undefined,
): string {
  const normalized = normalizeDepartment(poDept || prDept || "");
  return normalized === "-" ? "Tanpa Departemen" : normalized;
}

export async function getPurchasingAnalytics(
  params: AnalyticsQueryParams = {},
): Promise<PurchasingAnalyticsResponse> {
  const { preset, fromDate, toDate } = resolveDateRange(
    params.preset,
    params.from,
    params.to,
  );
  const supplierFilter = params.supplierId?.trim() || "";
  const departmentFilter = params.department?.trim() || "";
  const requestedItemId = params.itemId?.trim() || "";
  const rawCurr = (params.currency || "IDR").toUpperCase();
  const activeCurrency: CurrencyCode =
    rawCurr === "JPY" || rawCurr === "USD" ? rawCurr : "IDR";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today.getTime() + MS_PER_DAY);
  const requestedYear = params.year ? parseInt(params.year, 10) : NaN;

  const poDateWhere =
    fromDate || toDate
      ? {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        }
      : undefined;

  const [allActiveForMeta, scopedPos, prStatusGroups, deliveriesToday] =
    await Promise.all([
      prisma.purchaseOrder.findMany({
        where: { status: { notIn: ["CANCELLED", "DRAFT"] } },
        select: {
          id: true,
          poNumber: true,
          poDate: true,
          currency: true,
          notes: true,
          purposeProject: true,
          department: true,
          supplierId: true,
          supplier: { select: { id: true, code: true, name: true, currency: true, address: true } },
          purchaseRequest: { select: { department: true } },
          details: {
            select: {
              itemId: true,
              qty: true,
              unitPrice: true,
              item: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
        },
      }),
      prisma.purchaseOrder.findMany({
        where: {
          status: { notIn: ["CANCELLED", "DRAFT"] },
          ...(poDateWhere ? { poDate: poDateWhere } : {}),
        },
        orderBy: { poDate: "asc" },
        select: {
          id: true,
          poNumber: true,
          poDate: true,
          expectedDelivery: true,
          status: true,
          currency: true,
          department: true,
          notes: true,
          purposeProject: true,
          supplierId: true,
          supplier: {
            select: { id: true, code: true, name: true, currency: true, address: true },
          },
          purchaseRequest: {
            select: { department: true },
          },
          details: {
            select: {
              id: true,
              itemId: true,
              qty: true,
              receivedQty: true,
              unit: true,
              unitPrice: true,
              item: {
                select: { id: true, code: true, name: true, unit: true },
              },
            },
          },
          deliveries: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { shipDate: "asc" },
            select: { shipDate: true },
          },
          receivings: {
            orderBy: { receivedAt: "asc" },
            select: { receivedAt: true },
          },
        },
      }),
      prisma.purchaseRequest.groupBy({
        by: ["status"],
        where: {
          status: { notIn: ["DRAFT", "CANCELLED", "REJECTED"] },
          ...(poDateWhere ? { requestDate: poDateWhere } : {}),
        },
        _count: { _all: true },
      }),
      prisma.delivery.count({
        where: {
          status: { not: "CANCELLED" },
          shipDate: { gte: today, lt: tomorrow },
        },
      }),
    ]);

  // Build slicer metadata & 12-month audit matrix from all active POs
  const metaSupplierMap = new Map<string, { id: string; code: string; name: string }>();
  const metaDepartmentSet = new Set<string>();
  const metaItemMap = new Map<
    string,
    { id: string; code: string; name: string; unit: string | null; poCount: number }
  >();
  const currencySet = new Set<CurrencyCode>(["IDR"]);
  const yearSet = new Set<number>([today.getFullYear()]);

  for (const po of allActiveForMeta) {
    currencySet.add(resolvePoCurrency(po).code);
    yearSet.add(po.poDate.getFullYear());
    if (po.supplier) {
      metaSupplierMap.set(po.supplier.id, {
        id: po.supplier.id,
        code: po.supplier.code,
        name: po.supplier.name,
      });
    }
    metaDepartmentSet.add(
      resolvePoDepartment(po.department, po.purchaseRequest?.department),
    );
    const seenItemsInPo = new Set<string>();
    for (const d of po.details) {
      if (!d.item) continue;
      const existing = metaItemMap.get(d.item.id) || {
        id: d.item.id,
        code: d.item.code,
        name: d.item.name,
        unit: d.item.unit,
        poCount: 0,
      };
      if (!seenItemsInPo.has(d.item.id)) {
        existing.poCount += 1;
        seenItemsInPo.add(d.item.id);
      }
      metaItemMap.set(d.item.id, existing);
    }
  }

  const availableCurrencies: CurrencyCode[] = (["IDR", "JPY", "USD"] as CurrencyCode[]).filter(
    (c) => currencySet.has(c),
  );
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);
  const auditYear =
    !Number.isNaN(requestedYear) && yearSet.has(requestedYear)
      ? requestedYear
      : availableYears[0] ?? today.getFullYear();

  // Hitung Matriks Rekap 12 Bulan (Supplier x Jan..Des) & Deteksi Nomor PO Bolong
  const matrixMap = new Map<string, AuditMatrixRow>();
  const seqSet = new Set<number>();
  let totalInYear = 0;

  for (const po of allActiveForMeta) {
    const poYear = po.poDate.getFullYear();
    if (poYear !== auditYear) continue;
    totalInYear++;

    const seqMatch = po.poNumber.trim().match(/^(\d+)\//);
    if (seqMatch) {
      const seqNum = parseInt(seqMatch[1], 10);
      if (!Number.isNaN(seqNum) && seqNum > 0) {
        seqSet.add(seqNum);
      }
    }

    if (!po.supplier) continue;
    const poCurr = resolvePoCurrency(po).code;
    const poAmount = po.details.reduce(
      (sum, d) => sum + Number(d.qty) * Number(d.unitPrice),
      0,
    );
    const monthIdx = po.poDate.getMonth(); // 0..11

    let row = matrixMap.get(po.supplierId);
    if (!row) {
      row = {
        supplierId: po.supplierId,
        code: po.supplier.code,
        name: po.supplier.name,
        currency: poCurr,
        months: Array.from({ length: 12 }, (_, idx) => ({
          month: idx + 1,
          poCount: 0,
          totalAmount: 0,
        })),
        totalPoCount: 0,
        totalAmount: 0,
      };
      matrixMap.set(po.supplierId, row);
    }
    row.months[monthIdx].poCount += 1;
    row.months[monthIdx].totalAmount += poAmount;
    row.totalPoCount += 1;
    row.totalAmount += poAmount;
  }

  const auditRows = Array.from(matrixMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "id"),
  );

  const seqValues = Array.from(seqSet).sort((a, b) => a - b);
  const minSeq = seqValues.length > 0 ? seqValues[0] : null;
  const maxSeq = seqValues.length > 0 ? seqValues[seqValues.length - 1] : null;
  const missingPoNumbers: { sequence: number; formatted: string }[] = [];
  let totalMissingCount = 0;
  if (minSeq !== null && maxSeq !== null && maxSeq - minSeq <= 5000) {
    for (let s = minSeq; s <= maxSeq; s++) {
      if (!seqSet.has(s)) {
        totalMissingCount++;
        if (missingPoNumbers.length < 100) {
          missingPoNumbers.push({
            sequence: s,
            formatted: String(s).padStart(4, "0"),
          });
        }
      }
    }
  }

  const metaSuppliers = Array.from(metaSupplierMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "id"),
  );
  const metaDepartments = Array.from(metaDepartmentSet.values()).sort((a, b) =>
    a.localeCompare(b, "id"),
  );
  const metaItems = Array.from(metaItemMap.values()).sort((a, b) => {
    if (b.poCount !== a.poCount) return b.poCount - a.poCount;
    return a.name.localeCompare(b.name, "id");
  });

  // Apply currency, supplier, and department slicers so charts never mix IDR/JPY/USD
  const filteredPos = scopedPos.filter((po) => {
    if (resolvePoCurrency(po).code !== activeCurrency) return false;
    if (supplierFilter && po.supplierId !== supplierFilter) return false;
    if (departmentFilter) {
      const dept = resolvePoDepartment(
        po.department,
        po.purchaseRequest?.department,
      );
      if (dept !== departmentFilter) return false;
    }
    return true;
  });

  // Determine whether spendTrend should use weekly or monthly buckets
  let spanDays = 180;
  if (fromDate && toDate) {
    spanDays = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / MS_PER_DAY));
  } else if (filteredPos.length >= 2) {
    const first = filteredPos[0].poDate.getTime();
    const last = filteredPos[filteredPos.length - 1].poDate.getTime();
    spanDays = Math.max(1, Math.round((last - first) / MS_PER_DAY));
  }
  const useWeekly = preset === "30d" || (fromDate && toDate && spanDays <= 60) || false;

  // Pre-seed spend trend buckets when explicit date bounds exist so empty periods stay visible
  const trendMap = new Map<string, SpendTrendPoint>();
  if (fromDate && toDate && spanDays <= 400) {
    const cursor = new Date(fromDate);
    while (cursor <= toDate) {
      const { key, label } = getBucketInfo(cursor, useWeekly);
      if (!trendMap.has(key)) {
        trendMap.set(key, { key, label, totalAmount: 0, poCount: 0 });
      }
      if (useWeekly) {
        cursor.setDate(cursor.getDate() + 7);
      } else {
        cursor.setMonth(cursor.getMonth() + 1, 1);
      }
    }
    const endBucket = getBucketInfo(toDate, useWeekly);
    if (!trendMap.has(endBucket.key)) {
      trendMap.set(endBucket.key, {
        key: endBucket.key,
        label: endBucket.label,
        totalAmount: 0,
        poCount: 0,
      });
    }
  }

  let totalSpend = 0;
  let outstandingValue = 0;
  let outstandingUnits = 0;
  let closedPoCount = 0;

  const supplierAgg = new Map<
    string,
    { supplierId: string; code: string; name: string; totalAmount: number; poCount: number }
  >();
  const deptAgg = new Map<
    string,
    { department: string; totalAmount: number; poCount: number }
  >();
  const itemAgg = new Map<
    string,
    {
      itemId: string;
      code: string;
      name: string;
      unit: string | null;
      totalAmount: number;
      totalQty: number;
      poIds: Set<string>;
    }
  >();

  // Price history collection per item across filteredPos (ordered ascending by poDate)
  type RawPriceObservation = {
    poDate: Date;
    poNumber: string;
    supplierId: string;
    supplierName: string;
    unitPrice: number;
    qty: number;
    currency: "IDR" | "JPY" | "USD";
  };
  const itemPriceObsMap = new Map<
    string,
    {
      item: { id: string; code: string; name: string; unit: string | null };
      observations: RawPriceObservation[];
    }
  >();

  const supplierPerfMap = new Map<
    string,
    {
      supplierId: string;
      code: string;
      name: string;
      poCount: number;
      evaluatedCount: number;
      onTimeCount: number;
      leadTimeSumDays: number;
      leadTimeCount: number;
    }
  >();

  let closedCount = 0;
  let closedAmount = 0;
  let partialCount = 0;
  let partialAmount = 0;
  let waitingDeliveryCount = 0;
  let waitingDeliveryAmount = 0;
  let waitingReceivingCount = 0;
  let waitingReceivingAmount = 0;
  let otherActiveCount = 0;
  let otherActiveAmount = 0;

  const outstandingItemsList: OperationalOutstandingItem[] = [];
  const recentPOsRaw: OperationalRecentPo[] = [];

  for (const po of filteredPos) {
    const dept = resolvePoDepartment(po.department, po.purchaseRequest?.department);
    const currencyInfo = resolvePoCurrency(po);
    const poAmount = po.details.reduce(
      (sum, d) => sum + Number(d.qty) * Number(d.unitPrice),
      0,
    );

    totalSpend += poAmount;
    if (po.status === "CLOSED" || po.status === "RECEIVED") {
      closedPoCount += 1;
    }

    // Trend bucket
    const { key: bucketKey, label: bucketLabel } = getBucketInfo(po.poDate, useWeekly);
    const existingBucket = trendMap.get(bucketKey) || {
      key: bucketKey,
      label: bucketLabel,
      totalAmount: 0,
      poCount: 0,
    };
    existingBucket.totalAmount += poAmount;
    existingBucket.poCount += 1;
    trendMap.set(bucketKey, existingBucket);

    // Supplier ranking
    const supEntry = supplierAgg.get(po.supplierId) || {
      supplierId: po.supplierId,
      code: po.supplier.code,
      name: po.supplier.name,
      totalAmount: 0,
      poCount: 0,
    };
    supEntry.totalAmount += poAmount;
    supEntry.poCount += 1;
    supplierAgg.set(po.supplierId, supEntry);

    // Department spend
    const deptEntry = deptAgg.get(dept) || {
      department: dept,
      totalAmount: 0,
      poCount: 0,
    };
    deptEntry.totalAmount += poAmount;
    deptEntry.poCount += 1;
    deptAgg.set(dept, deptEntry);

    // PO status breakdown
    if (po.status === "CLOSED" || po.status === "RECEIVED") {
      closedCount++;
      closedAmount += poAmount;
    } else if (
      po.status === "PARTIALLY_DELIVERED" ||
      po.status === "PARTIALLY_RECEIVED"
    ) {
      partialCount++;
      partialAmount += poAmount;
    } else if (po.status === "WAITING_RECEIVING") {
      waitingReceivingCount++;
      waitingReceivingAmount += poAmount;
    } else if (po.status === "SENT" || po.status === "WAITING_DELIVERY") {
      waitingDeliveryCount++;
      waitingDeliveryAmount += poAmount;
    } else {
      otherActiveCount++;
      otherActiveAmount += poAmount;
    }

    // Supplier performance (OTD & Lead time)
    const perfEntry = supplierPerfMap.get(po.supplierId) || {
      supplierId: po.supplierId,
      code: po.supplier.code,
      name: po.supplier.name,
      poCount: 0,
      evaluatedCount: 0,
      onTimeCount: 0,
      leadTimeSumDays: 0,
      leadTimeCount: 0,
    };
    perfEntry.poCount += 1;
    const actualDate =
      po.receivings[0]?.receivedAt ?? po.deliveries[0]?.shipDate ?? null;
    if (actualDate) {
      const leadDays = Math.max(
        0,
        Math.round((actualDate.getTime() - po.poDate.getTime()) / MS_PER_DAY),
      );
      perfEntry.leadTimeSumDays += leadDays;
      perfEntry.leadTimeCount += 1;

      if (po.expectedDelivery) {
        const deadline = new Date(po.expectedDelivery);
        deadline.setHours(23, 59, 59, 999);
        perfEntry.evaluatedCount += 1;
        if (actualDate.getTime() <= deadline.getTime()) {
          perfEntry.onTimeCount += 1;
        }
      }
    }
    supplierPerfMap.set(po.supplierId, perfEntry);

    // Item details
    for (const d of po.details) {
      const unitPrice = Number(d.unitPrice);
      const lineTotal = Number(d.qty) * unitPrice;

      // Top spend per item
      const itemEntry = itemAgg.get(d.itemId) || {
        itemId: d.itemId,
        code: d.item.code,
        name: d.item.name,
        unit: d.item.unit,
        totalAmount: 0,
        totalQty: 0,
        poIds: new Set<string>(),
      };
      itemEntry.totalAmount += lineTotal;
      itemEntry.totalQty += d.qty;
      itemEntry.poIds.add(po.id);
      itemAgg.set(d.itemId, itemEntry);

      // Price observation (only positive unitPrice)
      if (unitPrice > 0) {
        const obsGroup = itemPriceObsMap.get(d.itemId) || {
          item: d.item,
          observations: [],
        };
        obsGroup.observations.push({
          poDate: po.poDate,
          poNumber: po.poNumber,
          supplierId: po.supplierId,
          supplierName: po.supplier.name,
          unitPrice,
          qty: d.qty,
          currency: currencyInfo.code,
        });
        itemPriceObsMap.set(d.itemId, obsGroup);
      }

      // Outstanding
      if (po.status !== "CLOSED" && po.status !== "RECEIVED") {
        const remaining = Math.max(0, d.qty - d.receivedQty);
        if (remaining > 0) {
          const remVal = remaining * unitPrice;
          outstandingUnits += remaining;
          outstandingValue += remVal;
          outstandingItemsList.push({
            id: d.id,
            poId: po.id,
            poNumber: po.poNumber,
            poDate: po.poDate.toISOString(),
            supplierName: po.supplier.name,
            itemName: d.item.name,
            qty: d.qty,
            receivedQty: d.receivedQty,
            remainingQty: remaining,
            unit: d.unit || d.item.unit,
            remainingValue: remVal,
          });
        }
      }
    }

    recentPOsRaw.push({
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate.toISOString(),
      supplierName: po.supplier.name,
      department: dept,
      status: po.status,
      totalAmount: poAmount,
      currency: currencyInfo.code,
    });
  }

  const spendTrend: SpendTrendPoint[] = Array.from(trendMap.values()).sort((a, b) =>
    a.key.localeCompare(b.key),
  );

  const supplierRanking: SupplierRankingItem[] = Array.from(supplierAgg.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 10)
    .map((s) => ({
      ...s,
      sharePercent: totalSpend > 0 ? Math.round((s.totalAmount / totalSpend) * 1000) / 10 : 0,
    }));

  const departmentSpend: DepartmentSpendItem[] = Array.from(deptAgg.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .map((d) => ({
      ...d,
      sharePercent: totalSpend > 0 ? Math.round((d.totalAmount / totalSpend) * 1000) / 10 : 0,
    }));

  const topItemsBySpend: TopSpendItem[] = Array.from(itemAgg.values())
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 10)
    .map((it) => ({
      itemId: it.itemId,
      code: it.code,
      name: it.name,
      unit: it.unit,
      totalAmount: it.totalAmount,
      totalQty: it.totalQty,
      poCount: it.poIds.size,
      avgUnitPrice: it.totalQty > 0 ? Math.round(it.totalAmount / it.totalQty) : 0,
    }));

  // Price alerts (items with >= 2 PO price observations, sorted by deltaPercent desc)
  const priceAlertsAll: PriceAlertItem[] = [];
  for (const [id, group] of itemPriceObsMap.entries()) {
    const obs = group.observations;
    if (obs.length < 2) continue;
    const first = obs[0];
    const latest = obs[obs.length - 1];
    if (first.unitPrice <= 0) continue;
    const deltaAmount = latest.unitPrice - first.unitPrice;
    const deltaPercent = Math.round(((deltaAmount / first.unitPrice) * 100) * 10) / 10;
    const uniqSuppliers = new Set(obs.map((o) => o.supplierId));
    priceAlertsAll.push({
      itemId: id,
      code: group.item.code,
      name: group.item.name,
      unit: group.item.unit,
      currency: latest.currency,
      firstPrice: first.unitPrice,
      latestPrice: latest.unitPrice,
      deltaAmount,
      deltaPercent,
      firstDate: first.poDate.toISOString(),
      latestDate: latest.poDate.toISOString(),
      pointCount: obs.length,
      supplierCount: uniqSuppliers.size,
    });
  }
  priceAlertsAll.sort((a, b) => {
    if (b.deltaPercent !== a.deltaPercent) return b.deltaPercent - a.deltaPercent;
    return b.deltaAmount - a.deltaAmount;
  });
  const priceAlerts = priceAlertsAll.slice(0, 15);

  const avgPriceChangePct =
    priceAlertsAll.length > 0
      ? Math.round(
          (priceAlertsAll.reduce((sum, p) => sum + p.deltaPercent, 0) /
            priceAlertsAll.length) *
            10,
        ) / 10
      : null;

  // Build selectedItemPriceTrend
  const targetItemId =
    (requestedItemId && itemPriceObsMap.has(requestedItemId) ? requestedItemId : "") ||
    priceAlerts[0]?.itemId ||
    topItemsBySpend[0]?.itemId ||
    requestedItemId ||
    metaItems[0]?.id ||
    "";

  const selectedObsGroup = targetItemId ? itemPriceObsMap.get(targetItemId) : undefined;
  let selectedItemPriceTrend: SelectedItemPriceTrend = {
    item: null,
    summary: null,
    suppliers: [],
    points: [],
  };

  if (selectedObsGroup && selectedObsGroup.observations.length > 0) {
    const obs = selectedObsGroup.observations;
    const supKeyMap = new Map<
      string,
      { key: string; id: string; name: string; color: string }
    >();

    const points = obs.map((o, idx) => {
      let supSeries = supKeyMap.get(o.supplierId);
      if (!supSeries) {
        const seriesIdx = supKeyMap.size;
        supSeries = {
          key: `sup_${seriesIdx}`,
          id: o.supplierId,
          name: o.supplierName,
          color: SUPPLIER_LINE_COLORS[seriesIdx % SUPPLIER_LINE_COLORS.length],
        };
        supKeyMap.set(o.supplierId, supSeries);
      }

      return {
        index: idx + 1,
        label: formatShortDate(o.poDate),
        dateIso: o.poDate.toISOString(),
        poNumber: o.poNumber,
        supplierName: o.supplierName,
        unitPrice: o.unitPrice,
        qty: o.qty,
        [supSeries.key]: o.unitPrice,
      };
    });

    const prices = obs.map((o) => o.unitPrice);
    const startPrice = obs[0].unitPrice;
    const endPrice = obs[obs.length - 1].unitPrice;
    const changeAmount = endPrice - startPrice;
    const changePercent =
      startPrice > 0
        ? Math.round(((changeAmount / startPrice) * 100) * 10) / 10
        : 0;

    selectedItemPriceTrend = {
      item: {
        id: selectedObsGroup.item.id,
        code: selectedObsGroup.item.code,
        name: selectedObsGroup.item.name,
        unit: selectedObsGroup.item.unit,
        currency: obs[obs.length - 1].currency,
      },
      summary: {
        startPrice,
        endPrice,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
        changeAmount,
        changePercent,
        pointCount: obs.length,
      },
      suppliers: Array.from(supKeyMap.values()),
      points,
    };
  } else if (targetItemId) {
    const metaMatch = metaItemMap.get(targetItemId);
    if (metaMatch) {
      selectedItemPriceTrend.item = {
        id: metaMatch.id,
        code: metaMatch.code,
        name: metaMatch.name,
        unit: metaMatch.unit,
        currency: "IDR",
      };
    }
  }

  // Supplier performance
  const supplierPerformance: SupplierPerformanceItem[] = Array.from(
    supplierPerfMap.values(),
  )
    .sort((a, b) => b.poCount - a.poCount)
    .slice(0, 12)
    .map((s) => ({
      supplierId: s.supplierId,
      code: s.code,
      name: s.name,
      poCount: s.poCount,
      evaluatedCount: s.evaluatedCount,
      onTimeCount: s.onTimeCount,
      otdRate:
        s.evaluatedCount > 0
          ? Math.round((s.onTimeCount / s.evaluatedCount) * 1000) / 10
          : null,
      avgLeadTimeDays:
        s.leadTimeCount > 0
          ? Math.round((s.leadTimeSumDays / s.leadTimeCount) * 10) / 10
          : null,
    }));

  // PO Fulfillment status
  const poStatus: PoStatusBreakdown[] = [
    {
      key: "CLOSED",
      label: "Selesai (Closed / Received)",
      count: closedCount,
      totalAmount: closedAmount,
      color: "#059669",
    },
    {
      key: "PARTIAL",
      label: "Parsial (Kirim / Terima)",
      count: partialCount,
      totalAmount: partialAmount,
      color: "#D97706",
    },
    {
      key: "WAITING_RECEIVING",
      label: "Menunggu Gudang",
      count: waitingReceivingCount,
      totalAmount: waitingReceivingAmount,
      color: "#2563EB",
    },
    {
      key: "WAITING_DELIVERY",
      label: "Menunggu Supplier / Kirim",
      count: waitingDeliveryCount,
      totalAmount: waitingDeliveryAmount,
      color: "#14213D",
    },
  ];
  if (otherActiveCount > 0) {
    poStatus.push({
      key: "REVISED",
      label: "Revisi",
      count: otherActiveCount,
      totalAmount: otherActiveAmount,
      color: "#64748B",
    });
  }

  // PR Pipeline
  const prCounts = new Map<string, number>();
  for (const g of prStatusGroups) {
    prCounts.set(g.status, g._count._all);
  }
  const prWaitingPoCount =
    (prCounts.get("APPROVED") ?? 0) + (prCounts.get("PARTIAL_PO") ?? 0);

  const prPipeline: PrPipelineStage[] = [
    {
      key: "PENDING_APPROVAL",
      label: "Menunggu Approval Dept",
      count: prCounts.get("PENDING_APPROVAL") ?? 0,
      color: "#94A3B8",
    },
    {
      key: "APPROVED",
      label: "Approved (Siap PO)",
      count: prCounts.get("APPROVED") ?? 0,
      color: "#D97706",
    },
    {
      key: "PARTIAL_PO",
      label: "Partial PO",
      count: prCounts.get("PARTIAL_PO") ?? 0,
      color: "#F59E0B",
    },
    {
      key: "ORDERED",
      label: "Sudah Diterbitkan PO",
      count: (prCounts.get("ORDERED") ?? 0) + (prCounts.get("CONVERTED") ?? 0),
      color: "#2563EB",
    },
    {
      key: "PARTIAL_RECEIVED",
      label: "Sebagian Diterima",
      count: prCounts.get("PARTIAL_RECEIVED") ?? 0,
      color: "#7C3AED",
    },
    {
      key: "COMPLETED",
      label: "Selesai (Completed)",
      count: prCounts.get("COMPLETED") ?? 0,
      color: "#059669",
    },
  ];

  const completionRate =
    filteredPos.length > 0
      ? Math.round((closedPoCount / filteredPos.length) * 100)
      : 0;

  return {
    meta: {
      suppliers: metaSuppliers,
      departments: metaDepartments,
      items: metaItems,
      availableCurrencies,
      activeCurrency,
      resolvedRange: {
        from: fromDate ? toIsoDateOnly(fromDate) : null,
        to: toDate ? toIsoDateOnly(toDate) : null,
      },
    },
    kpis: {
      totalSpend,
      activePoCount: filteredPos.length,
      outstandingValue,
      outstandingUnits,
      prWaitingPoCount,
      deliveriesToday,
      completionRate,
      avgPriceChangePct,
    },
    spendTrend,
    supplierRanking,
    departmentSpend,
    topItemsBySpend,
    priceAlerts,
    selectedItemPriceTrend,
    supplierPerformance,
    fulfillment: {
      poStatus,
      prPipeline,
    },
    operational: {
      recentPOs: recentPOsRaw.slice(-8).reverse(),
      outstandingItems: outstandingItemsList
        .sort((a, b) => b.remainingValue - a.remainingValue)
        .slice(0, 15),
    },
    auditMatrix: {
      year: auditYear,
      availableYears,
      rows: auditRows,
      sequenceAudit: {
        totalInYear,
        minSeq,
        maxSeq,
        totalMissingCount,
        missingPoNumbers,
      },
    },
  };
}
