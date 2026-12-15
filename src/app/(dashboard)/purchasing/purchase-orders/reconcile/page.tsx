"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Upload,
  ArrowLeft,
  Building2,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Package,
  Layers,
  TrendingUp,
  Search,
  Sparkles,
  AlertTriangle,
  Link2,
  Unlink,
  Check,
  Info,
  ListFilter,
  Eye,
  Save,
  ArrowRight,
  Truck,
  X,
} from "lucide-react";
import { Card, PageTitle, Badge } from "@/components/ui";

type ReconcileItem = {
  id: string; // purchaseOrderDetailId
  itemId: string;
  code?: string;
  description: string;
  unitPrice?: number;
  orderedQty: number;
  orderedUnit: string;
  packageQty: number | null;
  packageUnit: string | null;
  packageSize: number | null;
  receivedQty: number;
  receivedPackageQty: number | null;
  completionPct: number;
  status: "COMPLETE" | "PARTIAL" | "PENDING";
  suratJalans: string[];
  matchType?: "EXACT" | "FUZZY" | "ALIAS" | "QTY_MATCH" | "NONE";
  matchScore?: number;
  incomingDescription?: string | null;
  incomingCode?: string | null;
};

type UnmatchedIncomingItem = {
  code?: string;
  description: string;
  orderedQty: number;
  receivedQty: number;
  unit: string;
  suratJalans: string[];
  suggestedMatch?: {
    poItemDescription: string;
    poItemCode: string;
    orderedQty: number;
    orderedUnit: string;
    rank: number;
    reason: string;
  } | null;
};

type IncomingPhysicalItem = {
  code: string;
  description: string;
  receivedQty: number;
  unit: string;
  suratJalans: string[];
  isMatched: boolean;
};

type RawShipment = {
  suratJalan: string;
  receiveDate: string;
  code: string;
  partName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  alreadyInDB?: boolean;
};

type ReconciledPO = {
  poNumber: string;
  poId: string;
  supplierId: string;
  supplierName: string;
  warehouseId?: string | null;
  warehouseName: string;
  inIncoming: boolean;
  reconcileStatus: "CLOSED" | "PARTIAL" | "PENDING" | "NO_INCOMING";
  dbStatus?: string;
  isAlreadyInputted?: boolean;
  alreadyInputtedReason?: string | null;
  existingDeliveryCount?: number;
  dbReceivedQtyTotal?: number;
  items: ReconcileItem[];
  unmatchedIncomingItems?: UnmatchedIncomingItem[];
  allIncomingItems?: IncomingPhysicalItem[];
  rawShipments?: RawShipment[];
  discrepancyCount?: number;
  totalOrderedItems: number;
  completedItems: number;
  overallPct: number;
};

type Summary = {
  totalInDB: number;
  totalInIncoming: number;
  matchedInDB: number;
  notInDB: number;
  dbPOsWithoutIncoming: number;
  closedPOs: number;
  partialPOs: number;
  pendingPOs: number;
  discrepancyPOs: number;
  fuzzyMatchedCount?: number;
  qtyMatchedCount?: number;
  unmatchedIncomingCount?: number;
  pendingInputPOs?: number;
  alreadyInputtedPOs?: number;
  discrepancyPendingCount?: number;
};

type UnmatchedIncomingSummaryRow = {
  key: string;
  code: string;
  description: string;
  poNumbers: string[];
  totalReceivedQty: number;
  suggestedPoItems: Array<{ itemId: string; code: string; name: string }>;
};

type QtyAliasProposal = {
  key: string;
  incomingCode: string;
  incomingDescription: string;
  targetItemId: string;
  targetItemCode: string;
  targetItemName: string;
  poCount: number;
  samplePoNumbers: string[];
};

type ReconcileResult = {
  summary: Summary;
  reconciled: ReconciledPO[];
  notInDB: string[];
  unmatchedIncomingSummary?: UnmatchedIncomingSummaryRow[];
  qtyAliasProposals?: QtyAliasProposal[];
};

const STATUS_CONFIG = {
  CLOSED: { label: "Completed (CLOSED)", color: "green" as const, icon: CheckCircle2 },
  PARTIAL: { label: "Partial (IN PROGRESS)", color: "amber" as const, icon: Clock },
  PENDING: { label: "Not Delivered", color: "blue" as const, icon: Clock },
  NO_INCOMING: { label: "No Incoming", color: "slate" as const, icon: XCircle },
};

const ITEM_STATUS_CONFIG = {
  COMPLETE: { label: "Complete", color: "green" as const },
  PARTIAL: { label: "Partial", color: "amber" as const },
  PENDING: { label: "Pending", color: "slate" as const },
};

export default function ReconcilePOPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReconcileResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedPOs, setExpandedPOs] = useState<Record<string, boolean>>({});
  const [mainTab, setMainTab] = useState<"PENDING" | "ALREADY_INPUTTED" | "ALL">("PENDING");
  const [filter, setFilter] = useState<"ALL" | "DISCREPANCY" | "CLOSED" | "PARTIAL" | "PENDING">("ALL");
  const [poSubTabs, setPoSubTabs] = useState<Record<string, "COMPARISON" | "INCOMING_LIST">>({});
  const [aliasSavedNotice, setAliasSavedNotice] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [committedPoMap, setCommittedPoMap] = useState<Record<string, boolean>>({});
  const [commitSuccessModal, setCommitSuccessModal] = useState<{
    updatedPOs: number;
    createdDeliveries: number;
    createdReceivings: number;
  } | null>(null);

  const [masterSuppliers, setMasterSuppliers] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [masterItems, setMasterItems] = useState<Array<{ id: string; code: string; name: string; unit: string | null }>>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [bulkAliasTargets, setBulkAliasTargets] = useState<Record<string, string>>({});
  const [bulkAliasFilter, setBulkAliasFilter] = useState<string>("");
  const [bulkSavingAliases, setBulkSavingAliases] = useState(false);
  const [savingQtyAliases, setSavingQtyAliases] = useState(false);
  const [savedQtyAliasesDone, setSavedQtyAliasesDone] = useState(false);
  const [dismissedProposalKeys, setDismissedProposalKeys] = useState<string[]>([]);
  const [showQtyProposalPanel, setShowQtyProposalPanel] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    Promise.all([
      fetch("/api/master/suppliers").then((r) => r.json()).catch(() => []),
      fetch("/api/master/items").then((r) => r.json()).catch(() => []),
    ]).then(([sups, items]) => {
      if (Array.isArray(sups)) {
        setMasterSuppliers(sups.filter((s: any) => s.isActive));
      }
      if (Array.isArray(items)) {
        setMasterItems(items);
      }
    });
  }, []);

  function togglePO(poNum: string) {
    setExpandedPOs((prev) => ({ ...prev, [poNum]: !prev[poNum] }));
  }

  function setPoTab(poNum: string, tab: "COMPARISON" | "INCOMING_LIST") {
    setPoSubTabs((prev) => ({ ...prev, [poNum]: tab }));
  }

  async function runReconcile(file: File, supplierIdOverride?: string) {
    const activeSupId = supplierIdOverride !== undefined ? supplierIdOverride : selectedSupplierId;
    setLoading(true);
    setError(null);
    setResult(null);
    setCommittedPoMap({});
    setBulkAliasTargets({});
    setSavedQtyAliasesDone(false);
    setDismissedProposalKeys([]);
    setShowQtyProposalPanel(true);

    try {
      const fd = new FormData();
      fd.append("file", file);
      if (activeSupId) {
        fd.append("supplierId", activeSupId);
      }

      const res = await fetch("/api/import/reconcile-po", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Failed to process reconciliation");
        return;
      }

      setResult(data);
      setFilter("ALL");

      const pendingList = (data.reconciled || []).filter((r: ReconciledPO) => !r.isAlreadyInputted);
      const expanded: Record<string, boolean> = {};

      if (pendingList.length > 0) {
        setMainTab("PENDING");
        pendingList.forEach((r: ReconciledPO) => {
          if ((r.unmatchedIncomingItems && r.unmatchedIncomingItems.length > 0) || r.reconcileStatus === "PARTIAL") {
            expanded[r.poNumber] = true;
          }
        });
        if (Object.keys(expanded).length === 0) {
          pendingList.slice(0, 5).forEach((r: ReconciledPO) => {
            expanded[r.poNumber] = true;
          });
        }
      } else {
        // Jika seluruh incoming dalam file sudah pernah diinput sebelumnya, tampilkan tab arsip
        setMainTab("ALREADY_INPUTTED");
        (data.reconciled || []).slice(0, 3).forEach((r: ReconciledPO) => {
          expanded[r.poNumber] = true;
        });
      }

      setExpandedPOs(expanded);
    } catch {
      setError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFile(file);
    await runReconcile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleBulkSaveAliasesAndReconcile() {
    if (!result?.unmatchedIncomingSummary?.length) return;
    const entries = result.unmatchedIncomingSummary.filter((row) => bulkAliasTargets[row.key]);
    if (entries.length === 0) {
      setError("Select at least one target Master Item before saving aliases.");
      return;
    }

    setBulkSavingAliases(true);
    setError(null);
    try {
      for (const row of entries) {
        const keys = [row.description.trim().toUpperCase()];
        if (row.code && !row.code.toUpperCase().includes("DLV") && !row.code.toUpperCase().includes("/DN/")) {
          keys.push(row.code.trim().toUpperCase());
        }
        const res = await fetch("/api/import/reconcile-po/alias", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            incomingKeys: keys,
            targetItemId: bulkAliasTargets[row.key],
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Failed to save alias for ${row.description}`);
        }
      }

      setAliasSavedNotice(
        `${entries.length} item alias(es) permanently saved to database. Re-running reconciliation...`,
      );
      if (uploadedFile) {
        await runReconcile(uploadedFile);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to save bulk alias mappings.");
    } finally {
      setBulkSavingAliases(false);
    }
  }

  const activeProposals = (result?.qtyAliasProposals || []).filter(
    (p) => !dismissedProposalKeys.includes(p.key)
  );

  async function handleSaveQtyAliasProposals() {
    if (!result || activeProposals.length === 0) return;

    const batch = activeProposals.map((p) => {
      const keys = [p.incomingDescription.trim().toUpperCase()];
      if (
        p.incomingCode &&
        !p.incomingCode.toUpperCase().includes("DLV") &&
        !p.incomingCode.toUpperCase().includes("/DN/")
      ) {
        keys.push(p.incomingCode.trim().toUpperCase());
      }
      return {
        incomingKeys: keys,
        targetItemId: p.targetItemId,
      };
    });

    setSavingQtyAliases(true);
    setError(null);
    try {
      const res = await fetch("/api/import/reconcile-po/alias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to save automatic alias suggestions.");
      }

      const savedDescSet = new Set(
        activeProposals.map((p) => p.incomingDescription.trim().toUpperCase())
      );
      const savedCodeSet = new Set(
        activeProposals
          .map((p) => p.incomingCode?.trim().toUpperCase())
          .filter(Boolean)
      );

      setResult((prev) => {
        if (!prev) return prev;
        const updatedReconciled = prev.reconciled.map((po) => ({
          ...po,
          items: po.items.map((it) => {
            if (it.matchType !== "QTY_MATCH") return it;
            const descMatch =
              it.incomingDescription &&
              savedDescSet.has(it.incomingDescription.trim().toUpperCase());
            const codeMatch =
              it.incomingCode &&
              savedCodeSet.has(it.incomingCode.trim().toUpperCase());
            if (descMatch || codeMatch) {
              return { ...it, matchType: "ALIAS" as const, matchScore: 100 };
            }
            return it;
          }),
        }));

        return {
          ...prev,
          reconciled: updatedReconciled,
          summary: {
            ...prev.summary,
            qtyMatchedCount: updatedReconciled.reduce(
              (acc, po) => acc + po.items.filter((i) => i.matchType === "QTY_MATCH").length,
              0
            ),
          },
        };
      });

      setSavedQtyAliasesDone(true);
      setAliasSavedNotice(
        `${activeProposals.length} alias pair(s) from Qty Match permanently saved to Master ItemAlias.`
      );
      setTimeout(() => setAliasSavedNotice(null), 6000);
    } catch (err: any) {
      setError(err?.message || "Failed to save automatic alias suggestions.");
    } finally {
      setSavingQtyAliases(false);
    }
  }

  function recalculatePO(po: ReconciledPO): ReconciledPO {
    const completedItems = po.items.filter((i) => i.status === "COMPLETE").length;
    const totalItems = po.items.length;
    const overallPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;
    const reconcileStatus =
      completedItems === totalItems ? "CLOSED"
      : completedItems > 0 ? "PARTIAL"
      : "PENDING";

    const discrepancyCount = (po.unmatchedIncomingItems?.length || 0) +
      po.items.filter((i) => i.matchType === "FUZZY" || (i.status === "PENDING" && (po.unmatchedIncomingItems?.length || 0) > 0)).length;

    return {
      ...po,
      completedItems,
      overallPct,
      reconcileStatus,
      discrepancyCount,
    };
  }

  async function handleManualMapItem(
    poNumber: string,
    unmatchedItem: UnmatchedIncomingItem,
    targetItemDescription: string,
    saveAlias = true
  ) {
    if (!result || !targetItemDescription) return;

    const incomingKeyDesc = (unmatchedItem.description || "").trim().toUpperCase();
    const incomingKeyCode = unmatchedItem.code ? unmatchedItem.code.trim().toUpperCase() : null;

    if (saveAlias) {
      const keysToSave = [incomingKeyDesc];
      if (incomingKeyCode && !incomingKeyCode.includes("DLV") && !incomingKeyCode.includes("/DN/")) {
        keysToSave.push(incomingKeyCode);
      }

      fetch("/api/import/reconcile-po/alias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incomingKeys: keysToSave,
          targetItemDescription,
        }),
      }).catch((e) => console.warn("Could not save alias:", e));
    }

    let affectedOtherPOs = 0;
    let autoResolvedCount = 0;

    setResult((prev) => {
      if (!prev) return prev;

      const updatedReconciled = prev.reconciled.map((po) => {
        // Cek apakah PO ini adalah target PO atau PO lain yang punya item incoming sejenis
        const matchingUnmatchedInThisPO = (po.unmatchedIncomingItems ?? []).filter((u) => {
          if (incomingKeyCode && u.code && u.code.trim().toUpperCase() === incomingKeyCode) return true;
          if (u.description && u.description.trim().toUpperCase() === incomingKeyDesc) return true;
          return false;
        });

        // Jika bukan PO yang diklik dan tidak memiliki item incoming sejenis, biarkan tetap
        if (po.poNumber !== poNumber && matchingUnmatchedInThisPO.length === 0) {
          return po;
        }

        // Cek apakah PO ini memiliki item PO tujuan (targetItemDescription)
        const hasTargetPOItem = po.items.some((i) => i.description === targetItemDescription);
        if (!hasTargetPOItem) {
          return po;
        }

        let poModified = false;
        const claimedUnmatchedDescSet = new Set<string>();

        const updatedItems = po.items.map((i) => {
          if (i.description !== targetItemDescription) return i;

          // Ambil item incoming yang akan dipasangkan ke item PO ini
          const itemsToApply = po.poNumber === poNumber
            ? [unmatchedItem]
            : matchingUnmatchedInThisPO;

          if (itemsToApply.length === 0) return i;

          let addedQty = 0;
          const combinedSJs = [...i.suratJalans];
          const matchedIncomingDesc = i.incomingDescription || unmatchedItem.description;
          const matchedIncomingCode = i.incomingCode || unmatchedItem.code || null;

          for (const itemToApply of itemsToApply) {
            addedQty += itemToApply.receivedQty;
            claimedUnmatchedDescSet.add(itemToApply.description);
            for (const sj of itemToApply.suratJalans) {
              if (sj && !combinedSJs.includes(sj)) combinedSJs.push(sj);
            }
          }

          if (addedQty > 0) {
            poModified = true;
            if (po.poNumber !== poNumber) {
              autoResolvedCount += itemsToApply.length;
            }
          }

          const receivedQty = (i.receivedQty || 0) + addedQty;
          const masterPkgSize = i.packageSize;
          const receivedPackageQty = masterPkgSize && masterPkgSize > 0
            ? Math.round((receivedQty / masterPkgSize) * 100) / 100
            : null;
          const completionPct = i.orderedQty > 0
            ? (receivedQty >= i.orderedQty ? 100 : Math.min(99, Math.floor((receivedQty / i.orderedQty) * 100)))
            : 0;
          const status = completionPct >= 100 ? ("COMPLETE" as const) : completionPct > 0 ? ("PARTIAL" as const) : ("PENDING" as const);

          return {
            ...i,
            receivedQty,
            receivedPackageQty,
            completionPct,
            status,
            matchType: "ALIAS" as const,
            matchScore: 100,
            incomingDescription: matchedIncomingDesc,
            incomingCode: matchedIncomingCode,
            suratJalans: combinedSJs,
          };
        });

        if (poModified && po.poNumber !== poNumber) {
          affectedOtherPOs++;
        }

        // Hapus item yang sudah berhasil dipasangkan dari daftar unmatchedIncomingItems di PO ini
        const remainingUnmatched = (po.unmatchedIncomingItems ?? []).filter((u) => {
          if (po.poNumber === poNumber) {
            return u.description !== unmatchedItem.description || u.code !== unmatchedItem.code;
          }
          return !claimedUnmatchedDescSet.has(u.description);
        });

        // Update allIncomingItems jika ada
        const updatedAllIncoming = (po.allIncomingItems ?? []).map((ai) => {
          if (
            claimedUnmatchedDescSet.has(ai.description) ||
            (po.poNumber === poNumber && ai.description === unmatchedItem.description)
          ) {
            return { ...ai, isMatched: true };
          }
          return ai;
        });

        return recalculatePO({
          ...po,
          items: updatedItems,
          unmatchedIncomingItems: remainingUnmatched,
          allIncomingItems: updatedAllIncoming,
        });
      });

      // Hitung ulang ringkasan
      const closedPOs = updatedReconciled.filter((r) => r.reconcileStatus === "CLOSED").length;
      const partialPOs = updatedReconciled.filter((r) => r.reconcileStatus === "PARTIAL").length;
      const pendingPOs = updatedReconciled.filter((r) => r.reconcileStatus === "PENDING").length;
      const discrepancyPOs = updatedReconciled.filter((r) => (r.discrepancyCount || 0) > 0).length;
      const fuzzyMatchedCount = updatedReconciled.reduce(
        (acc, po) => acc + po.items.filter((i) => i.matchType === "FUZZY").length, 0
      );
      const unmatchedIncomingCount = updatedReconciled.reduce(
        (acc, po) => acc + (po.unmatchedIncomingItems?.length || 0), 0
      );

      return {
        ...prev,
        reconciled: updatedReconciled,
        summary: {
          ...prev.summary,
          closedPOs,
          partialPOs,
          pendingPOs,
          discrepancyPOs,
          fuzzyMatchedCount,
          unmatchedIncomingCount,
        },
      };
    });

    if (autoResolvedCount > 0) {
      setAliasSavedNotice(
        `⚡ Alias "${unmatchedItem.description}" saved! Automatically linked ${autoResolvedCount} similar item(s) across ${affectedOtherPOs} other PO(s).`
      );
    } else {
      setAliasSavedNotice(`⚡ Alias "${unmatchedItem.description}" saved and will auto-match in future files.`);
    }
    setTimeout(() => setAliasSavedNotice(null), 5000);
  }

  function handleUnmatchItem(poNumber: string, itemDescription: string) {
    if (!result) return;
    setResult((prev) => {
      if (!prev) return prev;
      const updatedReconciled = prev.reconciled.map((po) => {
        if (po.poNumber !== poNumber) return po;

        const targetItem = po.items.find((i) => i.description === itemDescription);
        if (!targetItem || !targetItem.incomingDescription) return po;

        const newUnmatched: UnmatchedIncomingItem = {
          code: targetItem.incomingCode || undefined,
          description: targetItem.incomingDescription,
          orderedQty: 0,
          receivedQty: targetItem.receivedQty,
          unit: targetItem.orderedUnit,
          suratJalans: targetItem.suratJalans,
        };

        const updatedItems = po.items.map((i) => {
          if (i.description !== itemDescription) return i;
          return {
            ...i,
            receivedQty: 0,
            receivedPackageQty: 0,
            completionPct: 0,
            status: "PENDING" as const,
            matchType: "NONE" as const,
            matchScore: 0,
            incomingDescription: null,
            incomingCode: null,
            suratJalans: [],
          };
        });

        const existingUnmatched = po.unmatchedIncomingItems ?? [];
        return recalculatePO({
          ...po,
          items: updatedItems,
          unmatchedIncomingItems: [...existingUnmatched, newUnmatched],
        });
      });

      const closedPOs = updatedReconciled.filter((r) => r.reconcileStatus === "CLOSED").length;
      const partialPOs = updatedReconciled.filter((r) => r.reconcileStatus === "PARTIAL").length;
      const pendingPOs = updatedReconciled.filter((r) => r.reconcileStatus === "PENDING").length;
      const discrepancyPOs = updatedReconciled.filter((r) => (r.discrepancyCount || 0) > 0).length;

      return {
        ...prev,
        reconciled: updatedReconciled,
        summary: {
          ...prev.summary,
          closedPOs,
          partialPOs,
          pendingPOs,
          discrepancyPOs,
        },
      };
    });
  }

  async function handleCommitIncoming(targetPoNumbers?: string[]) {
    if (!result) return;

    let posToCommit: ReconciledPO[] = [];
    if (targetPoNumbers && targetPoNumbers.length > 0) {
      posToCommit = result.reconciled.filter((p) => targetPoNumbers.includes(p.poNumber));
    } else if (mainTab === "PENDING") {
      // Fokus HANYA commit PO yang belum terinput ke database dan belum dicommit di sesi ini
      posToCommit = result.reconciled.filter(
        (p) => !p.isAlreadyInputted && !committedPoMap[p.poNumber]
      );
    } else {
      posToCommit = result.reconciled.filter((p) => !committedPoMap[p.poNumber]);
    }

    if (posToCommit.length === 0) {
      alert("No new incoming items need to be saved to the database.");
      return;
    }

    const hasDiscrepancies = posToCommit.some(
      (p) => (p.unmatchedIncomingItems?.length ?? 0) > 0
    );

    if (hasDiscrepancies) {
      const confirmCommit = window.confirm(
        "Notice: Some items are still unmatched / have different names.\nUnmatched items will not be recorded in PO receiving until you pair them.\n\nDo you want to continue saving to the database anyway?"
      );
      if (!confirmCommit) return;
    }

    setCommitting(true);
    setError(null);

    try {
      const res = await fetch("/api/import/reconcile-po/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pos: posToCommit }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Failed to save incoming data");
        return;
      }

      const updatedMap = { ...committedPoMap };
      if (Array.isArray(data.successfulPONumbers)) {
        data.successfulPONumbers.forEach((poNo: string) => {
          updatedMap[poNo] = true;
        });
      } else {
        posToCommit.forEach((p) => {
          updatedMap[p.poNumber] = true;
        });
      }
      setCommittedPoMap(updatedMap);

      if (data.errorCount > 0 && data.errors?.length > 0) {
        setError(`Some POs failed to save (${data.errorCount} issue(s)):\n${data.errors.slice(0, 5).join("\n")}`);
      }

      setCommitSuccessModal({
        updatedPOs: data.updatedPOs,
        createdDeliveries: data.createdDeliveries,
        createdReceivings: data.createdReceivings,
      });
    } catch (err: any) {
      setError(err.message || "An error occurred while saving data");
    } finally {
      setCommitting(false);
    }
  }

  // 1. Kategorisasi PO: Belum Terinput vs Sudah Selesai/Pernah Diinput
  const pendingInputList = (result?.reconciled ?? []).filter(
    (p) => !p.isAlreadyInputted && !committedPoMap[p.poNumber]
  );
  const alreadyInputtedList = (result?.reconciled ?? []).filter(
    (p) => p.isAlreadyInputted || committedPoMap[p.poNumber]
  );

  const pendingInputCount = pendingInputList.length;
  const alreadyInputtedCount = alreadyInputtedList.length;

  // 2. Daftar PO berdasarkan Sub Menu / Tab Utama yang aktif
  const tabScopedPOs =
    mainTab === "PENDING"
      ? pendingInputList
      : mainTab === "ALREADY_INPUTTED"
      ? alreadyInputtedList
      : (result?.reconciled ?? []);

  // 3. Filter sekunder di dalam tab aktif
  const filteredPOs = tabScopedPOs.filter((po) => {
    if (filter === "ALL") return true;
    if (filter === "DISCREPANCY") return (po.unmatchedIncomingItems && po.unmatchedIncomingItems.length > 0) || (po.discrepancyCount || 0) > 0;
    if (filter === "CLOSED") return po.reconcileStatus === "CLOSED";
    if (filter === "PARTIAL") return po.reconcileStatus === "PARTIAL";
    if (filter === "PENDING") return po.reconcileStatus === "PENDING";
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageTitle
        title="PO Incoming Reconciliation & Entry"
        subtitle="Match Excel delivery data against POs in the database, then save receiving records to the system"
        breadcrumb={["Purchase Orders", "Reconciliation"]}
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push("/purchasing/purchase-orders")}
              className="btn btn-light text-xs gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Back to POs
            </button>
            {result && (
              <button
                type="button"
                disabled={committing || (mainTab === "PENDING" && pendingInputCount === 0)}
                onClick={() => handleCommitIncoming()}
                className={`text-xs gap-1.5 shadow-sm font-semibold py-2 px-3.5 rounded-lg flex items-center transition-all cursor-pointer ${
                  pendingInputCount === 0 && mainTab === "PENDING"
                    ? "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                <Save className="w-4 h-4" />
                {committing
                  ? "Saving..."
                  : mainTab === "PENDING"
                  ? pendingInputCount > 0
                    ? `Record Unsaved Incoming (${pendingInputCount} PO) to Database`
                    : "All Incoming Recorded"
                  : mainTab === "ALREADY_INPUTTED"
                  ? `Record Selected to Database`
                  : `Record All Incoming (${result.reconciled.length} PO) to Database`}
              </button>
            )}
          </div>
        }
      />

      {/* Upload card */}
      <Card className="!p-6">
        <div className="flex flex-col lg:flex-row items-start lg:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-slate-800 text-sm">Upload Incoming File (Goods Receipt)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Format: <code className="bg-slate-100 px-1 rounded text-[11px]">incoming new purchasing.xlsx</code>
              {" "} - The system automatically matches by item CODE, part name, and saved alias history in the database.
            </p>
            {uploadedFile && (
              <p className="text-[11px] font-medium text-indigo-700 mt-1">
                Active file: {uploadedFile.name}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            <div className="min-w-56">
              <label htmlFor="reconcile-supplier-filter" className="sr-only">
                Filter Supplier
              </label>
              <div className="relative flex items-center">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-2.5 pointer-events-none" />
                <select
                  id="reconcile-supplier-filter"
                  value={selectedSupplierId}
                  onChange={async (e) => {
                    const nextSup = e.target.value;
                    setSelectedSupplierId(nextSup);
                    if (uploadedFile) {
                      await runReconcile(uploadedFile, nextSup);
                    }
                  }}
                  disabled={loading}
                  className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs font-medium text-slate-800 focus:border-[#14213D] focus:outline-none"
                >
                  <option value="">All Suppliers ({masterSuppliers.length})</option>
                  {masterSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                className="hidden"
                id="reconcile-upload"
              />
              <label
                htmlFor="reconcile-upload"
                className={`btn btn-primary text-sm px-5 py-2 gap-2 cursor-pointer whitespace-nowrap ${loading ? "opacity-50 pointer-events-none" : ""}`}
              >
                <Upload className="w-4 h-4" />
                {loading ? "Analyzing..." : result ? "Re-upload File" : "Select Incoming File"}
              </label>
            </div>
          </div>
        </div>
        {error && (
          <div className="mt-4 alert alert-danger flex items-center gap-2" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </Card>

      {aliasSavedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{aliasSavedNotice}</span>
        </div>
      )}

      {result && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Panel Preview Usulan Alias Otomatis dari Cocok Qty (1-to-1) */}
          {activeProposals.length > 0 && !savedQtyAliasesDone && (
            <div className="rounded-2xl border border-indigo-500/30 bg-card text-card-foreground shadow-xs overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-border bg-indigo-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setShowQtyProposalPanel((v) => !v)}
                  className="text-left flex items-start gap-2.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <span>Auto-Alias Suggestions from Qty Match ({activeProposals.length} Item(s))</span>
                      {showQtyProposalPanel ? (
                        <ChevronUp className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      )}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Pairs automatically detected from 1-to-1 PO Qty = Incoming Qty matches. Save to the Alias dictionary so future PO reconciliations auto-match immediately.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={savingQtyAliases}
                  onClick={handleSaveQtyAliasProposals}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-xs shrink-0 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {savingQtyAliases
                      ? "Saving..."
                      : `Save All Aliases to Master (${activeProposals.length})`}
                  </span>
                </button>
              </div>

              {showQtyProposalPanel && (
                <div className="max-h-72 overflow-y-auto divide-y divide-border">
                  {activeProposals.map((p) => (
                    <div
                      key={p.key}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 bg-card text-xs"
                    >
                      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground break-words">
                          {p.incomingDescription}
                        </span>
                        {p.incomingCode && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground border border-border">
                            {p.incomingCode}
                          </span>
                        )}
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400 break-words">
                          {p.targetItemCode ? `[${p.targetItemCode}] ` : ""}
                          {p.targetItemName}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
                          title={p.samplePoNumbers.join(", ")}
                        >
                          {p.poCount} PO
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDismissedProposalKeys((prev) => [...prev, p.key])
                          }
                          title="Exclude this pair"
                          className="p-1 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Panel Bulk Alias Mapping untuk Nama Barang Incoming Belum Terpetakan */}
          {result.unmatchedIncomingSummary && result.unmatchedIncomingSummary.length > 0 && (
            <Card bodyClassName="!p-0" className="border-amber-200">
              <div className="flex flex-col gap-3 border-b border-amber-200 bg-amber-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#D97706]" />
                    Unmapped Incoming Item Names ({result.unmatchedIncomingSummary.length} unique name(s))
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Map once to a Master Item / PO item so it is permanently saved in ItemAlias and automatically matched on future reconciliations.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bulkAliasFilter}
                      onChange={(e) => setBulkAliasFilter(e.target.value)}
                      placeholder="Filter Master Item dropdown..."
                      className="rounded-lg border border-amber-200 bg-white pl-8 pr-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      bulkSavingAliases ||
                      Object.values(bulkAliasTargets).filter(Boolean).length === 0
                    }
                    onClick={handleBulkSaveAliasesAndReconcile}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#14213D] hover:bg-[#1E2F54] disabled:opacity-50 px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <Save className="w-3.5 h-3.5 text-[#F59E0B]" />
                    {bulkSavingAliases
                      ? "Saving & Reconciling..."
                      : `Save Mapping (${Object.values(bulkAliasTargets).filter(Boolean).length}) & Re-reconcile`}
                  </button>
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {result.unmatchedIncomingSummary.map((row) => {
                  const q = bulkAliasFilter.trim().toLowerCase();
                  const filteredMaster = masterItems
                    .filter(
                      (m) =>
                        !q ||
                        m.name.toLowerCase().includes(q) ||
                        m.code.toLowerCase().includes(q),
                    )
                    .slice(0, 60);

                  return (
                    <div
                      key={row.key}
                      className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between bg-white"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{row.description}</span>
                          {row.code && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              {row.code}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Appears in {row.poNumbers.length} PO(s) ({row.poNumbers.slice(0, 3).join(", ")}
                          {row.poNumbers.length > 3 ? ", ..." : ""}) | Total Incoming Qty:{" "}
                          <strong>{row.totalReceivedQty.toLocaleString("id-ID")}</strong>
                        </div>
                      </div>

                      <div className="w-full sm:w-80 shrink-0">
                        <select
                          value={bulkAliasTargets[row.key] || ""}
                          onChange={(e) =>
                            setBulkAliasTargets((prev) => ({
                              ...prev,
                              [row.key]: e.target.value,
                            }))
                          }
                          className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                        >
                          <option value="">-- Select Target Master Item --</option>
                          {row.suggestedPoItems.length > 0 && (
                            <optgroup label="Candidate Items in Related POs">
                              {row.suggestedPoItems.map((cand) => (
                                <option key={`cand-${cand.itemId}`} value={cand.itemId}>
                                  [PO] {cand.code ? `[${cand.code}] ` : ""}{cand.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="All Master Items">
                            {filteredMaster.map((m) => (
                              <option key={m.id} value={m.id}>
                                [{m.code}] {m.name} {m.unit ? `(${m.unit})` : ""}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Incoming Focus & DB Note Banner */}
          <div className="p-4 rounded-xl border bg-gradient-to-r from-indigo-50/70 via-slate-50 to-emerald-50/40 border-slate-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-slate-700">
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg shrink-0 mt-0.5 sm:mt-0">
                <Info className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-900">
                  {pendingInputCount > 0 ? (
                    <span>
                      Focus: Showing <strong className="text-indigo-600">{pendingInputCount} PO(s)</strong> with incoming items{" "}
                      <span className="underline decoration-indigo-400 font-bold">not yet recorded</span> in the database.
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> All incoming items from this file are already completed / previously recorded in the database.
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {alreadyInputtedCount > 0 && (
                    <span>
                      <strong>{alreadyInputtedCount} PO(s)</strong> that were already completed / previously recorded have been moved to a separate sub-menu so you can stay focused.
                    </span>
                  )}
                  {result.summary.dbPOsWithoutIncoming > 0 && (
                    <span className="ml-1">
                      ({result.summary.dbPOsWithoutIncoming} other PO(s) in the DB without incoming items are hidden).
                    </span>
                  )}
                </div>
              </div>
            </div>

            {pendingInputCount > 0 && (
              <button
                type="button"
                disabled={committing}
                onClick={() => handleCommitIncoming()}
                className="py-2 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {committing ? "Saving..." : `Record ${pendingInputCount} Unsaved PO(s)`}
              </button>
            )}
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Card 1: Fokus Belum Terinput */}
            <div
              className={`p-4 rounded-xl border shadow-xs cursor-pointer transition-all ${
                mainTab === "PENDING"
                  ? "bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-200"
                  : "bg-white border-slate-200 hover:border-indigo-300"
              }`}
              onClick={() => {
                setMainTab("PENDING");
                setFilter("ALL");
              }}
            >
              <div className="flex items-center justify-between text-indigo-700 text-xs font-semibold mb-2">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-600" /> Not Yet Recorded (Focus)
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                  Priority
                </span>
              </div>
              <p className="text-2xl font-bold text-indigo-950">{pendingInputCount}</p>
              <p className="text-[11px] text-indigo-600 mt-1 font-medium">
                {pendingInputCount > 0 ? "Needs to be recorded in system" : "All recorded"}
              </p>
            </div>

            {/* Card 2: Perlu Koreksi Nama */}
            <div
              className={`p-4 rounded-xl border shadow-xs cursor-pointer transition-all ${
                filter === "DISCREPANCY" && mainTab === "PENDING"
                  ? "bg-rose-100/90 border-rose-300 ring-2 ring-rose-200"
                  : (result.summary.discrepancyPendingCount ?? 0) > 0 || (result.summary.discrepancyPOs ?? 0) > 0
                  ? "bg-rose-50 border-rose-200 hover:bg-rose-100/70"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
              onClick={() => {
                setMainTab("PENDING");
                setFilter("DISCREPANCY");
              }}
            >
              <div className="flex items-center gap-2 text-rose-700 text-xs font-semibold mb-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" /> Needs Name Correction
              </div>
              <p className="text-2xl font-bold text-rose-800">
                {pendingInputList.filter((p) => (p.unmatchedIncomingItems?.length || 0) > 0 || (p.discrepancyCount || 0) > 0).length}
              </p>
              <p className="text-[11px] text-rose-600 mt-1">Unmatched incoming items</p>
            </div>

            {/* Card 3: Siap Input Lengkap */}
            <div
              className={`p-4 rounded-xl border shadow-xs cursor-pointer transition-all ${
                filter === "CLOSED" && mainTab === "PENDING"
                  ? "bg-emerald-100 border-emerald-300 ring-2 ring-emerald-200"
                  : "bg-white border-slate-200 hover:border-emerald-300"
              }`}
              onClick={() => {
                setMainTab("PENDING");
                setFilter("CLOSED");
              }}
            >
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Ready for Full Entry
              </div>
              <p className="text-2xl font-bold text-emerald-800">
                {pendingInputList.filter((p) => p.reconcileStatus === "CLOSED").length}
              </p>
              <p className="text-[11px] text-emerald-600 mt-1">100% of items fulfilled</p>
            </div>

            {/* Card 4: Sudah Selesai / Terinput Sebelumnya */}
            <div
              className={`p-4 rounded-xl border shadow-xs cursor-pointer transition-all ${
                mainTab === "ALREADY_INPUTTED"
                  ? "bg-slate-100 border-slate-400 ring-2 ring-slate-300"
                  : "bg-slate-50 border-slate-200 hover:border-slate-300"
              }`}
              onClick={() => {
                setMainTab("ALREADY_INPUTTED");
                setFilter("ALL");
              }}
            >
              <div className="flex items-center justify-between text-slate-600 text-xs font-semibold mb-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-slate-500" /> Completed / Recorded
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                  Sub Menu
                </span>
              </div>
              <p className="text-2xl font-bold text-slate-800">{alreadyInputtedCount}</p>
              <p className="text-[11px] text-slate-500 mt-1">Grouped in separate sub-menu</p>
            </div>
          </div>

          {/* Sub Menu Navigasi Utama */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between border-b border-slate-200 pb-3 gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setMainTab("PENDING");
                  setFilter("ALL");
                }}
                className={`text-xs px-3.5 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  mainTab === "PENDING"
                    ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Unsaved Incoming</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  mainTab === "PENDING"
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-slate-200 text-slate-700"
                }`}>
                  {pendingInputCount} PO
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMainTab("ALREADY_INPUTTED");
                  setFilter("ALL");
                }}
                className={`text-xs px-3.5 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                  mainTab === "ALREADY_INPUTTED"
                    ? "bg-white text-emerald-800 shadow-xs ring-1 ring-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Previously Recorded / Completed</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  mainTab === "ALREADY_INPUTTED"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-700"
                }`}>
                  {alreadyInputtedCount} PO
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMainTab("ALL");
                  setFilter("ALL");
                }}
                className={`text-xs px-3 py-2 rounded-lg font-medium transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  mainTab === "ALL"
                    ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                <span>All ({result.reconciled.length})</span>
              </button>
            </div>

            {/* Filter Sekunder (Status PO di Tab Aktif) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400 font-medium">Filter:</span>
              {[
                { id: "ALL", label: `All (${tabScopedPOs.length})` },
                {
                  id: "DISCREPANCY",
                  label: `Name Mismatch (${tabScopedPOs.filter((p) => (p.unmatchedIncomingItems?.length || 0) > 0 || (p.discrepancyCount || 0) > 0).length})`,
                  alert: tabScopedPOs.some((p) => (p.unmatchedIncomingItems?.length || 0) > 0 || (p.discrepancyCount || 0) > 0),
                },
                { id: "CLOSED", label: `Complete (${tabScopedPOs.filter((p) => p.reconcileStatus === "CLOSED").length})` },
                { id: "PARTIAL", label: `Partial (${tabScopedPOs.filter((p) => p.reconcileStatus === "PARTIAL").length})` },
                { id: "PENDING", label: `None Yet (${tabScopedPOs.filter((p) => p.reconcileStatus === "PENDING").length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id as any)}
                  className={`text-[11px] px-2.5 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                    filter === tab.id
                      ? tab.alert
                        ? "bg-rose-600 text-white font-semibold"
                        : "bg-slate-800 text-white font-semibold"
                      : tab.alert
                      ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.alert && <AlertTriangle className="w-3 h-3 shrink-0" />}
                  {tab.label}
                </button>
              ))}
              {filter !== "ALL" && (
                <button
                  onClick={() => setFilter("ALL")}
                  className="text-[11px] text-slate-400 hover:text-slate-600 flex items-center gap-1 ml-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>

          {/* PO List */}
          <div className="space-y-3">
            {filteredPOs.length === 0 && (
              mainTab === "PENDING" && pendingInputCount === 0 ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-8 text-center space-y-3 animate-in fade-in">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-emerald-950 text-sm">All Incoming Already Completed / Recorded!</h4>
                    <p className="text-xs text-emerald-700 max-w-md mx-auto mt-1">
                      All goods deliveries in this file have already been recorded or marked as completed in the database.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMainTab("ALREADY_INPUTTED");
                      setFilter("ALL");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Open Sub Menu: Previously Recorded ({alreadyInputtedCount} PO)
                  </button>
                </div>
              ) : (
                <div className="text-center py-12 text-slate-400 text-sm bg-white rounded-xl border border-slate-200">
                  No POs match this filter.
                </div>
              )
            )}
            {filteredPOs.map((po) => {
              const cfg = STATUS_CONFIG[po.reconcileStatus];
              const Icon = cfg.icon;
              const isExpanded = expandedPOs[po.poNumber];
              const activeSubTab = poSubTabs[po.poNumber] || "COMPARISON";
              const unmatchedCount = po.unmatchedIncomingItems?.length ?? 0;
              const fuzzyCount = po.items.filter((i) => i.matchType === "FUZZY").length;
              const aliasCount = po.items.filter((i) => i.matchType === "ALIAS").length;
              const qtyMatchCount = po.items.filter((i) => i.matchType === "QTY_MATCH").length;
              const isCommitted = committedPoMap[po.poNumber];

              return (
                <div
                  key={po.poNumber}
                  className={`bg-white rounded-xl border shadow-xs transition-all overflow-hidden ${
                    isCommitted
                      ? "border-emerald-400 ring-1 ring-emerald-200 bg-emerald-50/10"
                      : po.isAlreadyInputted
                      ? "border-slate-200 bg-slate-50/30"
                      : unmatchedCount > 0
                      ? "border-rose-300 ring-1 ring-rose-100"
                      : "border-slate-200 hover:border-indigo-300"
                  }`}
                >
                  {/* PO Header */}
                  <div
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50/50"
                    onClick={() => togglePO(po.poNumber)}
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Icon className={`w-4 h-4 ${
                          po.reconcileStatus === "CLOSED" ? "text-emerald-500" :
                          po.reconcileStatus === "PARTIAL" ? "text-amber-500" :
                          "text-slate-400"
                        }`} />
                        <span className="font-bold text-slate-900 text-sm font-mono">{po.poNumber}</span>
                        <Badge color={cfg.color}>{cfg.label}</Badge>
                        <Badge color="slate">{po.supplierName}</Badge>
                        <span className="text-xs text-slate-400">{po.warehouseName}</span>

                        {isCommitted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Just Recorded to Database
                          </span>
                        ) : po.isAlreadyInputted ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300"
                            title={po.alreadyInputtedReason || "Previously recorded"}
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            {po.alreadyInputtedReason || "Previously Recorded"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Clock className="w-3 h-3 text-indigo-500" />
                            Not Yet Recorded in DB
                          </span>
                        )}

                        {unmatchedCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-300 animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            {unmatchedCount} Name Mismatch / Unmatched
                          </span>
                        )}

                        {aliasCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                            {aliasCount} Registered Alias(es)
                          </span>
                        )}

                        {qtyMatchCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Sparkles className="w-2.5 h-2.5 text-indigo-500" />
                            {qtyMatchCount} Qty Match
                          </span>
                        )}

                        {fuzzyCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            <Sparkles className="w-2.5 h-2.5 text-amber-500" />
                            {fuzzyCount} Fuzzy
                          </span>
                        )}
                      </div>

                      {/* Progress Bar */}
                      <div className="flex items-center gap-3">
                        <div className="w-40 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              po.overallPct >= 100 ? "bg-emerald-500" :
                              po.overallPct > 0 ? "bg-amber-400" :
                              "bg-slate-200"
                            }`}
                            style={{ width: `${po.overallPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-500 font-medium">
                          {po.completedItems}/{po.totalOrderedItems} items fulfilled ({po.overallPct}%)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={committing || isCommitted}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCommitIncoming([po.poNumber]);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                          isCommitted
                            ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                            : po.isAlreadyInputted
                            ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300"
                            : "bg-emerald-600 hover:bg-emerald-700 text-white"
                        }`}
                        title={
                          po.isAlreadyInputted
                            ? `This PO was previously completed/recorded in the database. Click to sync / re-record.`
                            : `Record incoming for PO ${po.poNumber} to database`
                        }
                      >
                        <Save className="w-3.5 h-3.5" />
                        {isCommitted ? "Saved" : po.isAlreadyInputted ? "Re-record" : "Record This PO"}
                      </button>
                      <div className="text-slate-400 pl-1">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Body */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/40">
                      {/* Sub-tab selection */}
                      <div className="flex items-center justify-between px-4 py-2 bg-slate-100/70 border-b border-slate-200 text-xs">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPoTab(po.poNumber, "COMPARISON"); }}
                            className={`px-3 py-1 rounded-md font-medium transition-colors ${
                              activeSubTab === "COMPARISON"
                                ? "bg-white text-indigo-700 shadow-2xs font-semibold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            PO Comparison & Name Correction
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPoTab(po.poNumber, "INCOMING_LIST"); }}
                            className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                              activeSubTab === "INCOMING_LIST"
                                ? "bg-white text-indigo-700 shadow-2xs font-semibold"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Physical Data in Incoming File ({po.allIncomingItems?.length || 0})
                          </button>
                        </div>
                        <span className="text-[11px] text-slate-400">PO ID: {po.poId}</span>
                      </div>

                      {/* Discrepancy Inspector Card (Penyorot Kesalahan Nama) */}
                      {po.unmatchedIncomingItems && po.unmatchedIncomingItems.length > 0 && activeSubTab === "COMPARISON" && (
                        <div className="p-4 bg-rose-50/90 border-b border-rose-200 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                                <span>Name Mismatch / Unmatched Detection ({po.unmatchedIncomingItems.length} item(s))</span>
                              </div>
                              <p className="text-[11px] text-rose-600 mt-0.5">
                                The following items were found in the incoming file, but their names do not match the PO.
                                Pair the item names before saving to the database:
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2.5">
                            {po.unmatchedIncomingItems.map((u, ui) => (
                              <div
                                key={ui}
                                className="p-3 bg-white rounded-lg border border-rose-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                              >
                                {/* Sisi Kiri: Data di Excel Incoming */}
                                <div className="space-y-1 md:w-5/12">
                                  <div className="text-[10px] text-rose-500 font-bold uppercase tracking-wider">
                                    Recorded in Incoming File (Excel):
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {u.code && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-700">
                                        {u.code}
                                      </span>
                                    )}
                                    <span className="font-bold text-slate-900">{u.description}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[11px]">
                                      Received: {u.receivedQty} {u.unit && !/^\d+$/.test(u.unit.trim()) ? u.unit : ""}
                                    </span>
                                  </div>
                                  {u.suratJalans.length > 0 && (
                                    <div className="text-[10px] text-slate-400 font-mono">
                                      DN: {u.suratJalans.join(", ")}
                                    </div>
                                  )}
                                </div>

                                {/* Sisi Kanan: Rekomendasi & Pasangkan */}
                                <div className="md:w-7/12 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t md:border-t-0 pt-2 md:pt-0 border-slate-100">
                                  {u.suggestedMatch ? (
                                    <div className="flex-1 p-2 rounded-md bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between gap-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[10px] font-bold text-emerald-700 uppercase">
                                          Recommended PO Match:
                                        </span>
                                        <span className="text-[10px] text-emerald-800 font-medium">
                                          {u.suggestedMatch.reason}
                                        </span>
                                      </div>
                                      <div className="font-semibold text-slate-900 truncate" title={u.suggestedMatch.poItemDescription}>
                                        [{u.suggestedMatch.poItemCode}] {u.suggestedMatch.poItemDescription}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleManualMapItem(po.poNumber, u, u.suggestedMatch!.poItemDescription, true)}
                                        className="mt-1 w-full py-1 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        Pair & Save Alias
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex-1 text-[11px] text-slate-400 italic">
                                      Select the matching PO item manually:
                                    </div>
                                  )}

                                  {/* Manual dropdown fallback */}
                                  <div className="sm:w-48 flex flex-col gap-1">
                                    <span className="text-[10px] text-slate-400">Select another PO item:</span>
                                    <select
                                      className="text-[11px] py-1 px-2 border rounded-md bg-slate-50 text-slate-700 focus:bg-white focus:outline-hidden cursor-pointer"
                                      defaultValue=""
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          handleManualMapItem(po.poNumber, u, e.target.value, true);
                                        }
                                      }}
                                    >
                                      <option value="">Select PO item...</option>
                                      {po.items.map((pi, pidx) => (
                                        <option key={pidx} value={pi.description}>
                                          [{pi.code || "-"}] {pi.description} (Ordered: {pi.orderedQty} {pi.orderedUnit})
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Tab 1: Komparasi PO & Status Rekonsiliasi */}
                      {activeSubTab === "COMPARISON" && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100 text-slate-500 uppercase text-[10px] font-semibold">
                              <tr>
                                <th className="px-3 py-2">Item Code</th>
                                <th className="px-3 py-2">PO Database Item vs Incoming File</th>
                                <th className="px-3 py-2 text-right">Ordered (Base)</th>
                                <th className="px-3 py-2 text-right">Ordered (Pkg)</th>
                                <th className="px-3 py-2 text-right">Received (Base)</th>
                                <th className="px-3 py-2 text-right">Received (Pkg)</th>
                                <th className="px-3 py-2 text-center">Progress</th>
                                <th className="px-3 py-2">Status</th>
                                <th className="px-3 py-2">Delivery Note No.</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {po.items.map((item, idx) => {
                                const ist = ITEM_STATUS_CONFIG[item.status];
                                const isDiscrepancyRow = item.status === "PENDING" && unmatchedCount > 0;

                                return (
                                  <tr
                                    key={idx}
                                    className={`hover:bg-slate-50/80 transition-colors ${
                                      isDiscrepancyRow ? "bg-amber-50/30" : ""
                                    }`}
                                  >
                                    <td className="px-3 py-2 font-mono text-slate-700 font-semibold whitespace-nowrap">
                                      {item.code || <span className="text-slate-300">—</span>}
                                    </td>
                                    <td className="px-3 py-2 text-slate-800 max-w-sm">
                                      <div className="font-semibold text-slate-900">{item.description}</div>
                                      {item.incomingDescription ? (
                                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                          {item.matchType === "ALIAS" ? (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                              Alias Match
                                            </span>
                                          ) : item.matchType === "QTY_MATCH" ? (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                              <Sparkles className="w-2.5 h-2.5 text-indigo-500" />
                                              QTY MATCH
                                            </span>
                                          ) : item.matchType === "FUZZY" ? (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                              <Sparkles className="w-2.5 h-2.5 text-amber-500" />
                                              Fuzzy {item.matchScore}%
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                              Matched
                                            </span>
                                          )}
                                          <span className="text-[10px] text-slate-500 italic truncate" title={`Name in Excel: ${item.incomingDescription}`}>
                                            In Excel: &ldquo;{item.incomingDescription}&rdquo;
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => handleUnmatchItem(po.poNumber, item.description)}
                                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[10px] text-rose-600 hover:bg-rose-50 font-medium transition-colors cursor-pointer"
                                            title="Unlink match if this is not the right item"
                                          >
                                            <Unlink className="w-2.5 h-2.5" /> Unlink
                                          </button>
                                        </div>
                                      ) : isDiscrepancyRow ? (
                                        <div className="text-[10px] text-amber-700 font-medium mt-0.5">
                                          ⚠️ No receiving recorded yet (likely a name mismatch with the incoming item above)
                                        </div>
                                      ) : null}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-700">
                                      {item.orderedQty.toLocaleString("id-ID")} <span className="text-slate-400">{item.orderedUnit}</span>
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-700 font-semibold">
                                      {item.packageQty != null
                                        ? <>{item.packageQty.toLocaleString("id-ID")} <span className="text-slate-400 font-normal">{item.packageUnit || "pkg"}</span></>
                                        : <span className="text-slate-300">—</span>
                                      }
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                      {item.receivedQty.toLocaleString("id-ID")} <span className="text-slate-400 font-normal">{item.orderedUnit}</span>
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-indigo-700">
                                      {item.receivedPackageQty != null
                                        ? <>{item.receivedPackageQty.toLocaleString("id-ID")} <span className="text-slate-400 font-normal">{item.packageUnit || "pkg"}</span></>
                                        : <span className="text-slate-300">—</span>
                                      }
                                    </td>
                                    <td className="px-3 py-2">
                                      <div className="flex items-center gap-2 justify-center">
                                        <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${
                                              item.completionPct >= 100 ? "bg-emerald-500" :
                                              item.completionPct > 0 ? "bg-amber-400" :
                                              "bg-slate-300"
                                            }`}
                                            style={{ width: `${Math.min(100, item.completionPct)}%` }}
                                          />
                                        </div>
                                        <span className="text-slate-600 text-[11px] font-bold">{item.completionPct}%</span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2">
                                      <Badge color={ist.color}>{ist.label}</Badge>
                                    </td>
                                    <td className="px-3 py-2 text-slate-500 text-[11px]">
                                      {item.suratJalans.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                          {item.suratJalans.map((sj, i) => (
                                            <span key={i} className="inline-block bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono text-[10px]">
                                              {sj}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="text-slate-300">—</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Tab 2: Daftar Seluruh Data Fisik Masuk di File Excel */}
                      {activeSubTab === "INCOMING_LIST" && (
                        <div className="p-3">
                          <div className="mb-2 text-xs font-semibold text-slate-700 flex items-center gap-2">
                            <ListFilter className="w-4 h-4 text-indigo-600" />
                            All Item Rows Recorded in the Incoming File for PO {po.poNumber}:
                          </div>
                          <div className="overflow-x-auto border rounded-lg">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-semibold">
                                <tr>
                                  <th className="px-3 py-2">Code in Excel</th>
                                  <th className="px-3 py-2">Part Name in Excel</th>
                                  <th className="px-3 py-2 text-right">Total Incoming Qty</th>
                                  <th className="px-3 py-2">Delivery Note</th>
                                  <th className="px-3 py-2">PO Match Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 bg-white">
                                {po.allIncomingItems && po.allIncomingItems.length > 0 ? (
                                  po.allIncomingItems.map((inc, iidx) => (
                                    <tr key={iidx} className="hover:bg-slate-50">
                                      <td className="px-3 py-2 font-mono font-bold text-slate-700">
                                        {inc.code || "—"}
                                      </td>
                                      <td className="px-3 py-2 font-medium text-slate-900">
                                        {inc.description}
                                      </td>
                                      <td className="px-3 py-2 text-right font-bold text-indigo-700">
                                        {inc.receivedQty.toLocaleString("id-ID")} {inc.unit && !/^\d+$/.test(inc.unit.trim()) ? inc.unit : ""}
                                      </td>
                                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                                        {inc.suratJalans.join(", ") || "—"}
                                      </td>
                                      <td className="px-3 py-2">
                                        {inc.isMatched ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Matched to PO
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                            <AlertTriangle className="w-3 h-3 text-rose-600" /> Name Mismatch / Unmatched
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))
                                ) : (
                                  <tr>
                                    <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                                      No physical incoming item data.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Sukses Commit ke Database */}
      {commitSuccessModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Incoming Successfully Recorded to Database!</h3>
              <p className="text-xs text-slate-500 mt-1">
                Physical receiving data from the incoming file has been recorded in the system and PO statuses have been updated automatically.
              </p>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Purchase Orders Updated:</span>
                <span className="font-bold text-slate-900">{commitSuccessModal.updatedPOs} PO(s)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Delivery Notes Created:</span>
                <span className="font-bold text-slate-900">{commitSuccessModal.createdDeliveries} Document(s)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Receivings Recorded:</span>
                <span className="font-bold text-slate-900">{commitSuccessModal.createdReceivings} Transaction(s)</span>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => router.push("/purchasing/purchase-orders")}
                className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                View PO List <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCommitSuccessModal(null)}
                className="py-2 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
