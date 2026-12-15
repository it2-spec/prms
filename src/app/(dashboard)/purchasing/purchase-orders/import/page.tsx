"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Layers,
  Link2,
  Loader2,
  Package,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  Upload,
} from "lucide-react";
import { Badge, Card, PageTitle } from "@/components/ui";
import { formatMoney } from "@/lib/format";

type MasterSupplier = {
  id: string;
  code: string;
  name: string;
  currency?: string;
  isActive: boolean;
};

type MasterItem = {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  paintingCode?: string | null;
};

type ParsedItem = {
  description: string;
  partNo?: string | null;
  manufacturer?: string | null;
  notes?: string | null;
  qty: number;
  unit: string;
  unitPrice: number;
  packageQty: number | null;
  packageUnit: string | null;
  packageSize: number | null;
  itemStatus: "EXISTING" | "NEW_AUTO_CREATE";
  matchedItemId: string;
  matchedItemCode?: string;
  matchedItemName?: string;
  suggestedItemCode: string;
  suggestedItemName: string;
  saveAliasFromRaw?: string;
};

type ParsedPO = {
  poNumber: string;
  poDate: string | null;
  supplierName: string;
  supplierStatus: "EXISTING" | "NEW_AUTO_CREATE";
  matchedSupplierId: string;
  suggestedSupplierCode: string;
  suggestedSupplierName: string;
  currency?: "IDR" | "JPY" | "USD";
  supplierAddress?: string | null;
  supplierPhone?: string | null;
  supplierContactPerson?: string | null;
  warehouseName?: string | null;
  matchedWarehouseId?: string;
  suggestedWarehouseCode?: string;
  department?: string | null;
  purposeProject?: string | null;
  expectedDelivery?: string | null;
  deliveryDateType?: "DATE" | "MONTH" | null;
  notes?: string | null;
  isDuplicateInDb: boolean;
  sourceFile?: string;
  items: ParsedItem[];
};

type FailedFile = {
  fileName: string;
  reason: string;
};

type Summary = {
  totalPOs: number;
  totalItems: number;
  totalNewSuppliers: number;
  totalNewItems: number;
  totalDuplicates: number;
};

type ItemMappingDecision = {
  mode: "UNDECIDED" | "LINK" | "NEW";
  targetItemId: string;
  newCode: string;
  newName: string;
};

function normKey(str: string): string {
  return str.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

const PARSE_CHUNK_SIZE = 10;
const COMMIT_CHUNK_SIZE = 25;

export default function ImportBatchPOPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [masterSuppliers, setMasterSuppliers] = useState<MasterSupplier[]>([]);
  const [masterItems, setMasterItems] = useState<MasterItem[]>([]);
  const [masterDepts, setMasterDepts] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [lockedSupplierId, setLockedSupplierId] = useState<string>("");
  const [currencyOverride, setCurrencyOverride] = useState<"IDR" | "JPY" | "USD">("IDR");

  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [parseProgress, setParseProgress] = useState({ done: 0, total: 0 });
  const [saving, setSaving] = useState(false);
  const [commitProgress, setCommitProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  const [parsedData, setParsedData] = useState<{
    summary: Summary;
    pos: ParsedPO[];
    failedFiles: FailedFile[];
  } | null>(null);

  const [itemDecisions, setItemDecisions] = useState<Record<string, ItemMappingDecision>>({});
  const [supplierEdits, setSupplierEdits] = useState<Record<string, { code: string; name: string }>>({});
  const [poDeptOverrides, setPoDeptOverrides] = useState<Record<string, string>>({});
  const [poDeptCustomMode, setPoDeptCustomMode] = useState<Record<string, boolean>>({});
  const [itemSearchFilter, setItemSearchFilter] = useState<Record<string, string>>({});
  const [expandedPOs, setExpandedPOs] = useState<Record<string, boolean>>({});
  const [commitResult, setCommitResult] = useState<{
    createdPoCount: number;
    createdItemCount: number;
    savedAliasCount: number;
    priceChanges: number;
  } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/master/suppliers").then((r) => r.json()).catch(() => []),
      fetch("/api/master/items").then((r) => r.json()).catch(() => []),
      fetch("/api/master/depts").then((r) => r.json()).catch(() => []),
    ]).then(([sups, items, depts]) => {
      if (Array.isArray(sups)) {
        setMasterSuppliers(sups.filter((s: MasterSupplier) => s.isActive));
      }
      if (Array.isArray(items)) {
        setMasterItems(items);
      }
      if (Array.isArray(depts)) {
        setMasterDepts(depts);
      }
    });
  }, []);

  const selectedSupplier = useMemo(
    () => masterSuppliers.find((s) => s.id === lockedSupplierId) || null,
    [masterSuppliers, lockedSupplierId],
  );

  function handleSelectSupplier(id: string) {
    setLockedSupplierId(id);
    const sup = masterSuppliers.find((s) => s.id === id);
    if (sup?.currency && ["IDR", "JPY", "USD"].includes(sup.currency)) {
      setCurrencyOverride(sup.currency as "IDR" | "JPY" | "USD");
    } else {
      setCurrencyOverride("IDR");
    }
  }

  function togglePOExpand(poNum: string) {
    setExpandedPOs((prev) => ({ ...prev, [poNum]: !prev[poNum] }));
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    setFiles(selected);
    setLoading(true);
    setError(null);
    setParsedData(null);
    setCommitResult(null);
    setItemDecisions({});
    setParseProgress({ done: 0, total: selected.length });

    const allPos: ParsedPO[] = [];
    const seenPoNums = new Set<string>();
    const allFailed: FailedFile[] = [];

    try {
      for (let i = 0; i < selected.length; i += PARSE_CHUNK_SIZE) {
        const chunk = selected.slice(i, i + PARSE_CHUNK_SIZE);
        const fd = new FormData();
        if (lockedSupplierId) {
          fd.append("lockedSupplierId", lockedSupplierId);
        }
        for (const f of chunk) fd.append("file", f);

        const res = await fetch("/api/parse-po-rekap", {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || "Failed to parse some PO Excel files");
        }

        if (Array.isArray(data.failedFiles)) {
          allFailed.push(...data.failedFiles);
        }

        for (const po of (data.pos || []) as ParsedPO[]) {
          const poKey = po.poNumber.toUpperCase();
          if (seenPoNums.has(poKey)) continue;
          seenPoNums.add(poKey);
          allPos.push({
            ...po,
            currency: lockedSupplierId ? currencyOverride : po.currency || "IDR",
          });
        }

        setParseProgress({
          done: Math.min(selected.length, i + chunk.length),
          total: selected.length,
        });
      }

      // Urutkan preview kronologis (terlama -> terbaru)
      allPos.sort((a, b) => {
        const da = a.poDate ? new Date(a.poDate).getTime() : 0;
        const db = b.poDate ? new Date(b.poDate).getTime() : 0;
        return (Number.isNaN(da) ? 0 : da) - (Number.isNaN(db) ? 0 : db);
      });

      const initialDecisions: Record<string, ItemMappingDecision> = {};
      const initialSupplierEdits: Record<string, { code: string; name: string }> = {};
      const newSupKeys = new Set<string>();
      let duplicateCount = 0;
      let totalItems = 0;

      for (const po of allPos) {
        if (po.isDuplicateInDb) duplicateCount++;
        if (po.supplierStatus === "NEW_AUTO_CREATE") {
          const supKey = normKey(po.supplierName);
          newSupKeys.add(supKey);
          if (!initialSupplierEdits[supKey]) {
            initialSupplierEdits[supKey] = {
              code: po.suggestedSupplierCode || "",
              name: po.suggestedSupplierName || po.supplierName,
            };
          }
        }
        for (const it of po.items) {
          totalItems++;
          if (it.itemStatus === "NEW_AUTO_CREATE" && !po.isDuplicateInDb) {
            const key = normKey(it.description);
            if (!initialDecisions[key]) {
              initialDecisions[key] = {
                mode: "UNDECIDED",
                targetItemId: "",
                newCode: it.suggestedItemCode || "",
                newName: it.description,
              };
            }
          }
        }
      }

      setSupplierEdits(initialSupplierEdits);
      setPoDeptOverrides({});
      setPoDeptCustomMode({});
      setItemDecisions(initialDecisions);
      setParsedData({
        summary: {
          totalPOs: allPos.length,
          totalItems,
          totalNewSuppliers: newSupKeys.size,
          totalNewItems: Object.keys(initialDecisions).length,
          totalDuplicates: duplicateCount,
        },
        pos: allPos,
        failedFiles: allFailed,
      });

      // Expand pertama 3 PO saja jika batch sangat besar agar UI tetap ringan
      const initialExpand: Record<string, boolean> = {};
      allPos.slice(0, 3).forEach((p) => {
        initialExpand[p.poNumber] = true;
      });
      setExpandedPOs(initialExpand);
    } catch (err: any) {
      setError(err?.message || "An error occurred while reading the Excel files.");
    } finally {
      setLoading(false);
    }
  }

  // Ringkasan barang unik yang belum terhubung ke Master Item
  const unmappedGroups = useMemo(() => {
    if (!parsedData) return [];
    const map = new Map<
      string,
      {
        key: string;
        rawDescription: string;
        partNo: string | null;
        unit: string;
        poNumbers: string[];
      }
    >();

    for (const po of parsedData.pos) {
      if (po.isDuplicateInDb) continue;
      for (const it of po.items) {
        if (it.itemStatus !== "NEW_AUTO_CREATE") continue;
        const key = normKey(it.description);
        const existing = map.get(key) || {
          key,
          rawDescription: it.description,
          partNo: it.partNo || null,
          unit: it.unit || "pcs",
          poNumbers: [],
        };
        if (!existing.poNumbers.includes(po.poNumber)) {
          existing.poNumbers.push(po.poNumber);
        }
        map.set(key, existing);
      }
    }

    return Array.from(map.values());
  }, [parsedData]);

  // PO yang departemennya kosong atau belum cocok dengan 10 Dept standar
  const canonicalDeptNames = useMemo(
    () => new Set(masterDepts.map((d) => d.name.toLowerCase())),
    [masterDepts],
  );

  const posNeedingDept = useMemo(() => {
    if (!parsedData) return [];
    return parsedData.pos.filter((po) => {
      if (po.isDuplicateInDb) return false;
      const cur = (po.department || "").trim();
      if (!cur || cur === "-") return true;
      return canonicalDeptNames.size > 0 && !canonicalDeptNames.has(cur.toLowerCase());
    });
  }, [parsedData, canonicalDeptNames]);

  const undecidedCount = useMemo(
    () =>
      unmappedGroups.filter((g) => {
        const d = itemDecisions[g.key];
        if (!d || d.mode === "UNDECIDED") return true;
        if (d.mode === "LINK" && !d.targetItemId) return true;
        if (d.mode === "NEW" && !d.newName.trim()) return true;
        return false;
      }).length,
    [unmappedGroups, itemDecisions],
  );

  function updateDecision(key: string, patch: Partial<ItemMappingDecision>) {
    setItemDecisions((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {
          mode: "UNDECIDED",
          targetItemId: "",
          newCode: "",
          newName: "",
        }),
        ...patch,
      },
    }));
  }

  function handleConfirmAllRemainingAsNew() {
    setItemDecisions((prev) => {
      const next = { ...prev };
      for (const g of unmappedGroups) {
        const cur = next[g.key];
        if (!cur || cur.mode === "UNDECIDED") {
          next[g.key] = {
            mode: "NEW",
            targetItemId: "",
            newCode: cur?.newCode || "",
            newName: cur?.newName || g.rawDescription,
          };
        }
      }
      return next;
    });
  }

  async function handleCommit() {
    if (!parsedData || parsedData.pos.length === 0) return;

    const readyPos = parsedData.pos.filter((p) => !p.isDuplicateInDb);
    if (readyPos.length === 0) {
      setError("All POs in this batch already exist in the database (duplicates).");
      return;
    }

    if (undecidedCount > 0) {
      setError(
        `There are still ${undecidedCount} unique item(s) that have not been mapped or confirmed as new items.`,
      );
      return;
    }

    setSaving(true);
    setError(null);
    setCommitProgress({ done: 0, total: readyPos.length });

    // Terapkan keputusan mapping barang ke seluruh baris PO + urutkan kronologis
    const resolvedPos = [...readyPos]
      .sort((a, b) => {
        const da = a.poDate ? new Date(a.poDate).getTime() : 0;
        const db = b.poDate ? new Date(b.poDate).getTime() : 0;
        return (Number.isNaN(da) ? 0 : da) - (Number.isNaN(db) ? 0 : db);
      })
      .map((po) => {
        const supKey = normKey(po.supplierName);
        const supEdit = po.supplierStatus === "NEW_AUTO_CREATE" ? supplierEdits[supKey] : undefined;
        const resolvedDept =
          poDeptOverrides[po.poNumber]?.trim() ||
          (po.department && po.department !== "-" ? po.department : null);
        return {
          ...po,
          department: resolvedDept,
          supplierName: supEdit?.name?.trim() || po.supplierName,
          suggestedSupplierName: supEdit?.name?.trim() || po.suggestedSupplierName,
          suggestedSupplierCode: supEdit?.code?.trim() || po.suggestedSupplierCode,
          currency: lockedSupplierId ? currencyOverride : po.currency || "IDR",
          items: po.items.map((it) => {
            if (it.itemStatus === "EXISTING") return it;
            const key = normKey(it.description);
            const decision = itemDecisions[key];
            if (decision?.mode === "LINK" && decision.targetItemId) {
              return {
                ...it,
                itemStatus: "EXISTING" as const,
                matchedItemId: decision.targetItemId,
                saveAliasFromRaw: it.description,
              };
            }
            if (decision?.mode === "NEW") {
              return {
                ...it,
                suggestedItemCode: decision.newCode.trim() || it.suggestedItemCode,
                suggestedItemName: decision.newName.trim() || it.description,
              };
            }
            return it;
          }),
        };
      });

    let createdPoCount = 0;
    let createdItemCount = 0;
    let savedAliasCount = 0;
    let priceChanges = 0;

    try {
      for (let i = 0; i < resolvedPos.length; i += COMMIT_CHUNK_SIZE) {
        const chunk = resolvedPos.slice(i, i + COMMIT_CHUNK_SIZE);
        const res = await fetch("/api/commit-po-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pos: chunk }),
        });

        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(data.error || "Failed to save part of the PO batch");
        }

        createdPoCount += Number(data.createdPoCount || 0);
        createdItemCount += Number(data.createdItemCount || 0);
        savedAliasCount += Number(data.savedAliasCount || 0);
        priceChanges += Number(data.priceChanges || 0);

        setCommitProgress({
          done: Math.min(resolvedPos.length, i + chunk.length),
          total: resolvedPos.length,
        });
      }

      setCommitResult({
        createdPoCount,
        createdItemCount,
        savedAliasCount,
        priceChanges,
      });
    } catch (err: any) {
      setError(err?.message || "Failed to save PO data to database.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageTitle
        title="Batch Import PO by Supplier (Excel)"
        subtitle="Lock Master Supplier, upload multiple PO files at once (1 file = 1 PO), and map items to Master Items or ItemAliases"
        breadcrumb={["Purchase Orders", "Batch Import"]}
        action={
          <button
            type="button"
            onClick={() => router.push("/purchasing/purchase-orders")}
            className="btn btn-light text-xs gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        }
      />

      {/* Step 1: Lock Supplier & Multi-file Upload */}
      {!parsedData && !commitResult && (
        <Card className="!p-6 sm:!p-8">
          <div className="space-y-6">
            {/* Supplier Master Selector */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-5 h-5 text-[#14213D] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    1. Select &amp; Lock Master Supplier (Recommended)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Prevents duplicate suppliers caused by capitalization differences, punctuation (PT vs PT.), or varying vendor Excel templates.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="locked-supplier"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Master Supplier
                  </label>
                  <select
                    id="locked-supplier"
                    value={lockedSupplierId}
                    onChange={(e) => handleSelectSupplier(e.target.value)}
                    disabled={loading}
                    className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#14213D] focus:outline-none"
                  >
                    <option value="">
                      Auto-Detect from Excel (Use for mixed suppliers)
                    </option>
                    {masterSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code}) [{s.currency || "IDR"}]
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="currency-override"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    PO Currency
                  </label>
                  <select
                    id="currency-override"
                    value={currencyOverride}
                    onChange={(e) =>
                      setCurrencyOverride(e.target.value as "IDR" | "JPY" | "USD")
                    }
                    disabled={loading || !lockedSupplierId}
                    className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#14213D] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="IDR">IDR (Rp)</option>
                    <option value="JPY">JPY (¥)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              {selectedSupplier && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  All uploaded files will be automatically linked to{" "}
                  <strong>{selectedSupplier.name}</strong> ({currencyOverride}).
                </div>
              )}
            </div>

            {/* File Dropzone / Picker */}
            <div className="flex flex-col items-center justify-center text-center space-y-4 py-6 rounded-xl border-2 border-dashed border-slate-200 bg-white px-4">
              <div className="w-14 h-14 rounded-2xl bg-[#14213D]/10 text-[#14213D] flex items-center justify-center">
                <FileSpreadsheet className="w-7 h-7" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-base font-bold text-slate-800">
                  2. Select PO Excel Files (50 - 100+ Files at Once)
                </h3>
                <p className="text-xs text-slate-500">
                  Files are parsed in batches of {PARSE_CHUNK_SIZE} to stay stable and avoid timeouts.
                </p>
              </div>

              {error && (
                <div
                  className="alert alert-danger flex items-center gap-2 max-w-lg w-full text-left"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {loading && parseProgress.total > 0 && (
                <div className="w-full max-w-md space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97706]" />
                      Processing Excel files...
                    </span>
                    <span>
                      {parseProgress.done} / {parseProgress.total} files
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#14213D] transition-all duration-200"
                      style={{
                        width: `${Math.round(
                          (parseProgress.done / Math.max(1, parseProgress.total)) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls"
                  multiple
                  onChange={handleFileSelect}
                  className="hidden"
                  id="batch-excel-upload"
                />
                <label
                  htmlFor="batch-excel-upload"
                  className={`inline-flex items-center gap-2 rounded-lg bg-[#14213D] hover:bg-[#1E2F54] text-white text-sm font-semibold px-6 py-2.5 shadow-sm cursor-pointer transition-colors ${
                    loading ? "opacity-50 pointer-events-none" : ""
                  }`}
                >
                  <Upload className="w-4 h-4 text-[#F59E0B]" />
                  {loading ? "Reading Files..." : "Select Multiple PO Files (.xlsx)"}
                </label>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 3: Success Screen */}
      {commitResult && (
        <Card className="!p-8">
          <div className="flex flex-col items-center justify-center text-center space-y-4 py-6">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900">PO Batch Saved Successfully!</h3>
              <p className="text-sm text-slate-600">
                <strong>{commitResult.createdPoCount} POs</strong> saved in chronological order,{" "}
                <strong>{commitResult.createdItemCount} new items</strong> created,{" "}
                <strong>{commitResult.savedAliasCount} item aliases</strong> saved permanently, and{" "}
                <strong>{commitResult.priceChanges} price updates</strong> recorded.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setParsedData(null);
                  setCommitResult(null);
                  setFiles([]);
                  setItemDecisions({});
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="btn btn-light text-xs gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Import Another Supplier / Batch
              </button>
              <button
                type="button"
                onClick={() => router.push("/purchasing/purchase-orders/reconcile")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Proceed to Incoming Reconciliation
              </button>
              <button
                type="button"
                onClick={() => router.push("/purchasing/purchase-orders")}
                className="btn btn-primary text-xs cursor-pointer"
              >
                View PO List
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Step 2: Unique Item Mapping + Preview */}
      {parsedData && !commitResult && (
        <div className="space-y-6">
          {error && (
            <div
              className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Failed files log */}
          {parsedData.failedFiles.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {parsedData.failedFiles.length} File{parsedData.failedFiles.length === 1 ? "" : "s"} Failed to Parse / No PO Data
                </span>
              </div>
              <ul className="max-h-32 overflow-y-auto space-y-1 text-xs text-amber-800 list-disc pl-5">
                {parsedData.failedFiles.map((f, i) => (
                  <li key={`${f.fileName}-${i}`}>
                    <strong>{f.fileName}</strong>: {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
                <Layers className="w-4 h-4 text-blue-600" />
                <span>Total POs Parsed</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{parsedData.summary.totalPOs}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
                <Package className="w-4 h-4 text-emerald-600" />
                <span>Total Item Rows</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{parsedData.summary.totalItems}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
                <Building2 className="w-4 h-4 text-purple-600" />
                <span>New Suppliers</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{parsedData.summary.totalNewSuppliers}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
                <Package className="w-4 h-4 text-amber-600" />
                <span>New Unique Items</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{unmappedGroups.length}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm col-span-2 sm:col-span-1">
              <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-500" />
                <span>Duplicate POs (Skipped)</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{parsedData.summary.totalDuplicates}</p>
            </div>
          </div>

          {/* Panel Edit Kode & Nama Standar Supplier Baru (jika mode auto-detect) */}
          {Object.keys(supplierEdits).length > 0 && (
            <Card bodyClassName="!p-0">
              <div className="border-b border-slate-200 bg-purple-50/60 px-5 py-4">
                <h3 className="text-sm font-bold text-slate-900">
                  New Suppliers Detected ({Object.keys(supplierEdits).length})
                </h3>
                <p className="text-xs text-slate-600">
                  Supplier codes are auto-generated cleanly (e.g. Shinanoa, Yahata, MCI, DNT). You can edit the Code and Standard Name before saving.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {Object.entries(supplierEdits).map(([supKey, edit]) => (
                  <div
                    key={supKey}
                    className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 bg-white"
                  >
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        Supplier Code *
                      </label>
                      <input
                        type="text"
                        value={edit.code}
                        onChange={(e) =>
                          setSupplierEdits((prev) => ({
                            ...prev,
                            [supKey]: { ...prev[supKey], code: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        Standard Supplier Name *
                      </label>
                      <input
                        type="text"
                        value={edit.name}
                        onChange={(e) =>
                          setSupplierEdits((prev) => ({
                            ...prev,
                            [supKey]: { ...prev[supKey], name: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Panel Departemen PO Belum Terisi / Tidak Dikenal */}
          {posNeedingDept.length > 0 && (
            <Card bodyClassName="!p-0">
              <div className="flex flex-col gap-3 border-b border-slate-200 bg-blue-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Missing / Unrecognized PO Destination Department ({posNeedingDept.length} POs)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Select one of the 10 standard departments or enter manually to keep department spend analytics accurate.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      setPoDeptOverrides((prev) => {
                        const next = { ...prev };
                        for (const p of posNeedingDept) {
                          if (!next[p.poNumber]) next[p.poNumber] = val;
                        }
                        return next;
                      });
                    }}
                    className="cursor-pointer rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    <option value="">Quick apply to all empty...</option>
                    {masterDepts.map((d) => (
                      <option key={d.id} value={d.name}>
                        [{d.code}] {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {posNeedingDept.map((po) => {
                  const val = poDeptOverrides[po.poNumber] ?? "";
                  const isCustom = poDeptCustomMode[po.poNumber] === true;
                  return (
                    <div
                      key={`dept-${po.poNumber}`}
                      className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between bg-white"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{po.poNumber}</span>
                          {po.poDate && (
                            <span className="text-[11px] text-slate-500">{po.poDate}</span>
                          )}
                          {po.department && (
                            <Badge color="amber">Excel: {po.department}</Badge>
                          )}
                        </div>
                        {po.purposeProject && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            Usage: {po.purposeProject}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-80 shrink-0">
                        <select
                          value={isCustom ? "__CUSTOM__" : val}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (nextVal === "__CUSTOM__") {
                              setPoDeptCustomMode((prev) => ({ ...prev, [po.poNumber]: true }));
                              setPoDeptOverrides((prev) => ({ ...prev, [po.poNumber]: "" }));
                            } else {
                              setPoDeptCustomMode((prev) => ({ ...prev, [po.poNumber]: false }));
                              setPoDeptOverrides((prev) => ({ ...prev, [po.poNumber]: nextVal }));
                            }
                          }}
                          className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                        >
                          <option value="">-- Select Department --</option>
                          {masterDepts.map((d) => (
                            <option key={d.id} value={d.name}>
                              [{d.code}] {d.name}
                            </option>
                          ))}
                          <option value="__CUSTOM__">Other Manual Entry...</option>
                        </select>

                        {isCustom && (
                          <input
                            type="text"
                            value={val}
                            onChange={(e) =>
                              setPoDeptOverrides((prev) => ({
                                ...prev,
                                [po.poNumber]: e.target.value,
                              }))
                            }
                            placeholder="Department name..."
                            className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Panel Mapping Barang Unik */}
          {unmappedGroups.length > 0 && (
            <Card bodyClassName="!p-0">
              <div className="flex flex-col gap-3 border-b border-slate-200 bg-amber-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Unique Item Name Mapping ({unmappedGroups.length} unrecognized names)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Link to a Master Item (saved to ItemAlias so future batches auto-match) or confirm creating a new Master Item.
                  </p>
                </div>
                {undecidedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmAllRemainingAsNew}
                    className="shrink-0 cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Mark All Remaining as New Items ({undecidedCount})
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {unmappedGroups.map((group) => {
                  const decision = itemDecisions[group.key] || {
                    mode: "UNDECIDED",
                    targetItemId: "",
                    newCode: "",
                    newName: group.rawDescription,
                  };
                  const q = (itemSearchFilter[group.key] || "").toLowerCase();
                  const filteredOptions = masterItems
                    .filter(
                      (m) =>
                        !q ||
                        m.name.toLowerCase().includes(q) ||
                        m.code.toLowerCase().includes(q) ||
                        (m.paintingCode || "").toLowerCase().includes(q),
                    )
                    .slice(0, 60);

                  const isDone =
                    (decision.mode === "LINK" && Boolean(decision.targetItemId)) ||
                    (decision.mode === "NEW" && Boolean(decision.newName.trim()));

                  return (
                    <div
                      key={group.key}
                      className={`p-4 space-y-3 ${isDone ? "bg-emerald-50/30" : "bg-white"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {group.rawDescription}
                            </span>
                            {isDone ? (
                              <Badge color="green">Ready</Badge>
                            ) : (
                              <Badge color="amber">Action Required</Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Appears in {group.poNumbers.length} POs ({group.poNumbers.slice(0, 3).join(", ")}
                            {group.poNumbers.length > 3 ? ", ..." : ""})
                            {group.partNo ? ` | Part No: ${group.partNo}` : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateDecision(group.key, { mode: "LINK" })}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                              decision.mode === "LINK"
                                ? "border-[#14213D] bg-[#14213D] text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            Link to Master
                          </button>
                          <button
                            type="button"
                            onClick={() => updateDecision(group.key, { mode: "NEW" })}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                              decision.mode === "NEW"
                                ? "border-[#D97706] bg-[#D97706] text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            Create New Item
                          </button>
                        </div>
                      </div>

                      {decision.mode === "LINK" && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={itemSearchFilter[group.key] || ""}
                              onChange={(e) =>
                                setItemSearchFilter((prev) => ({
                                  ...prev,
                                  [group.key]: e.target.value,
                                }))
                              }
                              placeholder="Filter Master Items..."
                              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={decision.targetItemId}
                              onChange={(e) =>
                                updateDecision(group.key, {
                                  mode: "LINK",
                                  targetItemId: e.target.value,
                                })
                              }
                              className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                            >
                              <option value="">-- Select Target Master Item --</option>
                              {filteredOptions.map((m) => (
                                <option key={m.id} value={m.id}>
                                  [{m.code}] {m.name} {m.unit ? `(${m.unit})` : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {decision.mode === "NEW" && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 bg-amber-50/50 p-3 rounded-lg border border-amber-200">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Item Code (optional / auto)
                            </label>
                            <input
                              type="text"
                              value={decision.newCode}
                              onChange={(e) =>
                                updateDecision(group.key, { newCode: e.target.value })
                              }
                              placeholder="e.g. CHM-001"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Standard Master Item Name *
                            </label>
                            <input
                              type="text"
                              value={decision.newName}
                              onChange={(e) =>
                                updateDecision(group.key, { newName: e.target.value })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* PO List Cards */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                PO Preview (Sorted Chronologically by PO Date)
              </h3>
              <span className="text-xs text-slate-500">
                {files.length} {files.length === 1 ? "file" : "files"} selected
              </span>
            </div>

            {parsedData.pos.map((po) => (
              <div
                key={po.poNumber}
                className={`bg-white rounded-xl border transition-all ${
                  po.isDuplicateInDb ? "border-red-200 bg-red-50/20" : "border-slate-200 shadow-sm"
                }`}
              >
                <div
                  onClick={() => togglePOExpand(po.poNumber)}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/50 rounded-xl"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm sm:text-base">{po.poNumber}</span>
                      {po.isDuplicateInDb ? (
                        <Badge color="red">Duplicate PO (Will Skip)</Badge>
                      ) : (
                        <Badge color="green">Ready to Import</Badge>
                      )}
                      {po.supplierStatus === "NEW_AUTO_CREATE" ? (
                        <Badge color="purple">New Supplier: {po.suggestedSupplierName}</Badge>
                      ) : (
                        <Badge color="slate">Supplier: {po.supplierName}</Badge>
                      )}
                      <Badge color="indigo">{po.currency || "IDR"}</Badge>
                      {po.poDate && <Badge color="blue">PO Date: {po.poDate}</Badge>}
                      {po.warehouseName && <Badge color="amber">Warehouse: {po.warehouseName}</Badge>}
                      {po.sourceFile && (
                        <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                          File: {po.sourceFile}
                        </span>
                      )}
                    </div>
                    {(po.department || po.purposeProject || po.expectedDelivery) && (
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                        {po.department && <span><strong>Dept:</strong> {po.department}</span>}
                        {po.purposeProject && <span><strong>Usage:</strong> {po.purposeProject}</span>}
                        {po.expectedDelivery && <span><strong>Delivery:</strong> {po.expectedDelivery}</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                    <span>{po.items.length} item</span>
                    {expandedPOs[po.poNumber] ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {expandedPOs[po.poNumber] && (
                  <div className="border-t border-slate-100 p-4 bg-slate-50/50 rounded-b-xl">
                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold">
                          <tr>
                            <th className="px-3 py-2">No</th>
                            <th className="px-3 py-2">Excel Item Text</th>
                            <th className="px-3 py-2">Mapping Status</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2">Unit</th>
                            <th className="px-3 py-2 text-right">Unit Price</th>
                            <th className="px-3 py-2 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {po.items.map((it, idx) => {
                            const decision =
                              it.itemStatus === "NEW_AUTO_CREATE"
                                ? itemDecisions[normKey(it.description)]
                                : null;
                            const poCurr = po.currency || "IDR";

                            return (
                              <tr key={idx} className="hover:bg-slate-50">
                                <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                                <td className="px-3 py-2 font-medium text-slate-800">
                                  <div>{it.description}</div>
                                  {it.matchedItemName && it.itemStatus === "EXISTING" && (
                                    <div className="text-[10px] text-emerald-700">
                                      Master: [{it.matchedItemCode}] {it.matchedItemName}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  {it.itemStatus === "EXISTING" ? (
                                    <Badge color="green">Matched Master / Alias</Badge>
                                  ) : decision?.mode === "LINK" && decision.targetItemId ? (
                                    <Badge color="blue">
                                      <Check className="w-3 h-3 mr-1" /> Alias to Master
                                    </Badge>
                                  ) : decision?.mode === "NEW" ? (
                                    <Badge color="purple">New Item: {decision.newName}</Badge>
                                  ) : (
                                    <Badge color="amber">Needs Mapping</Badge>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-bold text-slate-900">
                                  {it.qty.toLocaleString("id-ID")}
                                </td>
                                <td className="px-3 py-2">{it.unit}</td>
                                <td className="px-3 py-2 text-right">
                                  {formatMoney(it.unitPrice, poCurr)}
                                </td>
                                <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                  {formatMoney(it.qty * it.unitPrice, poCurr)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Action Footer Bar */}
          <div className="sticky bottom-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xl space-y-2">
            {saving && commitProgress.total > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Saving POs chronologically...</span>
                  <span>
                    {commitProgress.done} / {commitProgress.total} POs
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#D97706] transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        (commitProgress.done / Math.max(1, commitProgress.total)) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  setParsedData(null);
                  setFiles([]);
                  setItemDecisions({});
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="btn btn-light text-xs cursor-pointer"
                disabled={saving}
              >
                Cancel &amp; Re-upload
              </button>

              <div className="flex items-center gap-3">
                {undecidedCount > 0 && (
                  <span className="text-xs font-semibold text-amber-700">
                    Complete mapping for {undecidedCount} unique item(s) above before saving
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleCommit}
                  disabled={
                    saving ||
                    parsedData.summary.totalPOs - parsedData.summary.totalDuplicates <= 0 ||
                    undecidedCount > 0
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#14213D] hover:bg-[#1E2F54] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-6 py-2.5 shadow-md cursor-pointer"
                >
                  <Save className="w-4 h-4 text-[#F59E0B]" />
                  {saving
                    ? "Saving PO Batch..."
                    : `Save & Import ${parsedData.summary.totalPOs - parsedData.summary.totalDuplicates} POs`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
