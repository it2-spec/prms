"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  Lock,
  X,
  FileText,
  Send,
  Paperclip,
  Star,
} from "lucide-react";
import SearchableSelect from "@/components/SearchableSelect";
import MultiSelect from "@/components/MultiSelect";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { validatePackagingQty, stepPackagingQty } from "@/lib/packaging";
import {
  formatAccountingNumber,
  formatAccountingInputValue,
  parseAccountingInput,
} from "@/lib/format";

export type ItemOption = {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  packageUnit: string | null;
  packageSize: number | null;
  lastUnitPrice: number;
  description?: string | null;
};

export type SupplierOption = {
  id: string;
  code?: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  contactPerson?: string | null;
};

export type WarehouseOption = {
  id: string;
  code?: string;
  name: string;
};

export type DeptOption = {
  id: string;
  code: string;
  name: string;
};

type PoRow = {
  prDetailId?: string;
  itemId: string;
  customItemName?: string;
  prItemLabel?: string;
  description?: string;
  partNo?: string;
  manufacturer?: string;
  unit?: string;
  qty: number | string;
  packageQty: number | string;
  unitPrice: number | string;
};

interface PoFormProps {
  suggestedPoNumber?: string;
  departments?: DeptOption[];
  supplierItemMap?: Record<string, string[]>;
  items: ItemOption[];
  suppliers: SupplierOption[];
  warehouses: WarehouseOption[];
  initialPurchaseRequestId?: string;
  initialPrNumber?: string;
  initialDepartment?: string;
  initialPurposeProject?: string;
  initialRows?: Array<{
    prDetailId?: string;
    itemId: string;
    customItemName?: string;
    prItemLabel?: string;
    description?: string;
    unit?: string;
    qty: number | string;
    packageQty: number | string;
    unitPrice: number | string;
  }>;
  createPo: (formData: FormData) => Promise<{ error?: string; redirect?: string; poId?: string }>;
}

type QueuedQuotation = {
  tempId: string;
  file: File;
  vendorName: string;
  quotationNumber: string;
  totalAmount: string;
  isSelected: boolean;
  notes: string;
};

const DEFAULT_DEPTS = [
  "Painting Plant 1",
  "Painting Plant 2",
  "Injection Moulding",
  "Assembly",
  "Production Preparation",
  "Quality Control / QA",
  "Maintenance / Engineering",
  "Warehouse & Logistic",
  "Production Planning & Inventory Control",
  "Purchasing",
  "General Affair & HR",
];

function getTodayLocalDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function resolveAutoWarehouseId(deptName: string, warehouses: WarehouseOption[]): string {
  const norm = deptName.trim().toLowerCase();
  if (!norm) return "";

  if (norm.includes("painting 1") || norm.includes("painting plant 1")) {
    return (
      warehouses.find(
        (w) =>
          w.code?.toUpperCase() === "WH-PLANT1" ||
          w.name.toLowerCase().includes("painting plant 1")
      )?.id || ""
    );
  }

  if (norm.includes("painting 2") || norm.includes("painting plant 2")) {
    return (
      warehouses.find(
        (w) =>
          w.code?.toUpperCase() === "WH-PLANT2" ||
          w.name.toLowerCase().includes("painting plant 2")
      )?.id || ""
    );
  }

  if (norm.includes("production preparation") || norm === "pp") {
    return (
      warehouses.find(
        (w) =>
          w.code?.toUpperCase() === "WH-PREP" ||
          w.name.toLowerCase().includes("production preparation")
      )?.id || ""
    );
  }

  if (norm.includes("assembly") || norm === "assy") {
    return (
      warehouses.find(
        (w) =>
          w.code?.toUpperCase() === "WH-CP" ||
          w.name.toLowerCase().includes("childpart")
      )?.id || ""
    );
  }

  return "";
}

function createEmptyRow(defaultUnit = ""): PoRow {
  return {
    itemId: "",
    description: "",
    partNo: "",
    manufacturer: "",
    unit: defaultUnit,
    qty: "",
    packageQty: "",
    unitPrice: 0,
  };
}

function isRowFilled(row: PoRow): boolean {
  return Boolean(
    row.itemId ||
      row.customItemName?.trim() ||
      row.description?.trim() ||
      row.partNo?.trim() ||
      row.manufacturer?.trim() ||
      Number(row.qty) > 0 ||
      Number(row.unitPrice) > 0
  );
}

function isPendingNewItemId(id: string | undefined | null): boolean {
  return Boolean(id && (id.startsWith("NEW_PR_ITEM:") || id.startsWith("NEW_EXCEL_ITEM:")));
}

function numberToWordsEn(nilai: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const n = Math.floor(Math.abs(nilai));
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
  if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + numberToWordsEn(n % 100) : "");
  if (n < 1000000) return numberToWordsEn(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + numberToWordsEn(n % 1000) : "");
  if (n < 1000000000) return numberToWordsEn(Math.floor(n / 1000000)) + " Million" + (n % 1000000 ? " " + numberToWordsEn(n % 1000000) : "");
  if (n < 1000000000000)
    return numberToWordsEn(Math.floor(n / 1000000000)) + " Billion" + (n % 1000000000 ? " " + numberToWordsEn(n % 1000000000) : "");
  return (
    numberToWordsEn(Math.floor(n / 1000000000000)) + " Trillion" + (n % 1000000000000 ? " " + numberToWordsEn(n % 1000000000000) : "")
  );
}

function formatAmountInWords(nilai: number): string {
  if (nilai <= 0) return "Zero Rupiah";
  const hasil = numberToWordsEn(nilai).replace(/\s+/g, " ").trim();
  return `${hasil} Rupiah`;
}

function focusElement(el: HTMLElement | null | undefined) {
  if (!el) return;
  requestAnimationFrame(() => {
    el.focus();
    if (el instanceof HTMLInputElement && (el.type === "number" || el.type === "text")) {
      el.select();
    }
  });
}

const inputBaseClass =
  "w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition";

const cellInputClass =
  "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition";

export default function PoForm({
  suggestedPoNumber,
  departments = [],
  supplierItemMap = {},
  items,
  suppliers,
  warehouses,
  initialPurchaseRequestId,
  initialPrNumber,
  initialDepartment,
  initialPurposeProject,
  initialRows,
  createPo,
}: PoFormProps) {
  const router = useRouter();
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState<string>(() => getTodayLocalDateStr());
  const [supplierId, setSupplierId] = useState("");
  const [showAllItems, setShowAllItems] = useState(false);
  const [manualFormatOverride, setManualFormatOverride] = useState<"SIMPLE" | "PACKAGING" | null>(
    null
  );
  const [warehouseId, setWarehouseId] = useState<string>(() =>
    initialDepartment ? resolveAutoWarehouseId(initialDepartment, warehouses) : ""
  );
  const [showMultiDeptWarehouseDialog, setShowMultiDeptWarehouseDialog] = useState(false);
  const [selectedDepts, setSelectedDepts] = useState<string[]>(
    initialDepartment ? [initialDepartment] : []
  );
  const [purposeProject, setPurposeProject] = useState(initialPurposeProject || "");
  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [deliveryDateType, setDeliveryDateType] = useState<"DATE" | "MONTH">("DATE");
  const [notes, setNotes] = useState("");
  const [includeVat, setIncludeVat] = useState(true);

  const [linkedPrId, setLinkedPrId] = useState(initialPurchaseRequestId || "");
  const [linkedPrNumber, setLinkedPrNumber] = useState(initialPrNumber || "");

  const [showPrModal, setShowPrModal] = useState(false);
  const [loadingPrs, setLoadingPrs] = useState(false);
  const [availablePrs, setAvailablePrs] = useState<any[]>([]);
  const [prCount, setPrCount] = useState<number>(0);
  const [selectedPrForImport, setSelectedPrForImport] = useState<any | null>(null);
  const [selectedPrDetailChecklist, setSelectedPrDetailChecklist] = useState<string[]>([]);

  const [rows, setRows] = useState<PoRow[]>(
    initialRows && initialRows.length > 0 ? initialRows : [createEmptyRow("")]
  );

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Queued comparative quotations (uploaded right after PO creation)
  const [queuedQuotations, setQueuedQuotations] = useState<QueuedQuotation[]>([]);
  const [draftQuoteFile, setDraftQuoteFile] = useState<File | null>(null);
  const [draftQuoteVendor, setDraftQuoteVendor] = useState("");
  const [draftQuoteNumber, setDraftQuoteNumber] = useState("");
  const [draftQuoteAmount, setDraftQuoteAmount] = useState("");
  const [draftQuoteSelected, setDraftQuoteSelected] = useState(false);
  const [draftQuoteNotes, setDraftQuoteNotes] = useState("");
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quoteFileInputRef = useRef<HTMLInputElement>(null);

  // Keyboard & row focus state
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [pendingFocusRow, setPendingFocusRow] = useState<number | null>(null);
  const [pendingDeleteRow, setPendingDeleteRow] = useState<number | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    sourceIndex: number;
    existingIndex: number;
    itemId: string;
    itemLabel: string;
    existingQtyDisplay: string;
    incrementDisplay: string;
  } | null>(null);

  const itemSelectContainerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const descriptionRefs = useRef<(HTMLInputElement | null)[]>([]);
  const partNoRefs = useRef<(HTMLInputElement | null)[]>([]);
  const manufacturerRefs = useRef<(HTMLInputElement | null)[]>([]);
  const packageQtyRefs = useRef<(HTMLInputElement | null)[]>([]);
  const qtyRefs = useRef<(HTMLInputElement | null)[]>([]);
  const unitRefs = useRef<(HTMLInputElement | null)[]>([]);
  const unitPriceRefs = useRef<(HTMLInputElement | null)[]>([]);
  const lastSelectedItemIdRef = useRef<Record<number, string>>({});
  const duplicateDetectedRef = useRef(false);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const activeRowRef = useRef(activeRowIndex);
  activeRowRef.current = activeRowIndex;

  const shouldFocusNewRowRef = useRef(false);
  const submitPoRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    fetch("/api/purchase-requests?status=READY_FOR_PO")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setPrCount(data.length);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const stored = sessionStorage.getItem("imported_po_data");
      if (stored) {
        try {
          const parsedData = JSON.parse(stored);
          populateFromParsedData(parsedData, "Smart Import");
          sessionStorage.removeItem("imported_po_data");
        } catch (e) {
          console.error("Gagal membaca imported_po_data:", e);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openPrSelectorModal() {
    setShowPrModal(true);
    setLoadingPrs(true);
    try {
      const res = await fetch("/api/purchase-requests?status=READY_FOR_PO");
      if (res.ok) {
        const data = await res.json();
        setAvailablePrs(data);
        setPrCount(data.length);
        if (data.length > 0) {
          const current = data.find((p: any) => p.id === linkedPrId) || data[0];
          setSelectedPrForImport(current);
          const pendingIds = (current.details || [])
            .filter((d: any) => d.status === "PENDING" && !(d.poDetails && d.poDetails.length > 0))
            .map((d: any) => d.id);
          setSelectedPrDetailChecklist(pendingIds);
        }
      }
    } catch (err) {
      console.error("Gagal memuat daftar PR:", err);
    } finally {
      setLoadingPrs(false);
    }
  }

  function handleSelectPrInModal(prItem: any) {
    setSelectedPrForImport(prItem);
    const pendingIds = (prItem.details || [])
      .filter((d: any) => d.status === "PENDING" && !(d.poDetails && d.poDetails.length > 0))
      .map((d: any) => d.id);
    setSelectedPrDetailChecklist(pendingIds);
  }

  function togglePrDetailItemInModal(detailId: string) {
    setSelectedPrDetailChecklist((prev) =>
      prev.includes(detailId) ? prev.filter((id) => id !== detailId) : [...prev, detailId]
    );
  }

  function toggleSelectAllPrDetailsInModal() {
    if (!selectedPrForImport) return;
    const pendingIds = (selectedPrForImport.details || [])
      .filter((d: any) => d.status === "PENDING" && !(d.poDetails && d.poDetails.length > 0))
      .map((d: any) => d.id);

    if (selectedPrDetailChecklist.length === pendingIds.length) {
      setSelectedPrDetailChecklist([]);
    } else {
      setSelectedPrDetailChecklist(pendingIds);
    }
  }

  function handleConfirmImportPr() {
    if (!selectedPrForImport) return;
    const chosenDetails = (selectedPrForImport.details || []).filter(
      (d: any) => d.status === "PENDING" && selectedPrDetailChecklist.includes(d.id)
    );

    if (chosenDetails.length === 0) {
      alert("Please select at least 1 item to pull into the PO.");
      return;
    }

    setLinkedPrId(selectedPrForImport.id);
    setLinkedPrNumber(selectedPrForImport.prNumber);

    if (selectedPrForImport.department) {
      handleDepartmentsChange([selectedPrForImport.department]);
    }

    if (selectedPrForImport.purposeNotes && !purposeProject) {
      setPurposeProject(selectedPrForImport.purposeNotes);
    }

    const newRows: PoRow[] = chosenDetails.map((d: any) => {
      const dbItem = items.find((it) => it.id === d.itemId) || d.item;
      const pkgSize = dbItem?.packageSize ? Number(dbItem.packageSize) : null;
      const rawQty = Number(d.qty) || 1;
      const pkgQty = pkgSize && pkgSize > 0 ? Math.ceil(rawQty / pkgSize) : 1;
      const calculatedBaseQty = pkgSize && pkgSize > 0 ? pkgQty * pkgSize : rawQty;
      const isNewCustom = !d.itemId && Boolean(d.customItemName?.trim());

      return {
        prDetailId: d.id,
        itemId: d.itemId || (isNewCustom ? `NEW_PR_ITEM:${d.id}` : ""),
        customItemName: isNewCustom ? d.customItemName.trim() : undefined,
        prItemLabel: d.item
          ? `${d.item.code} - ${d.item.name}${d.item.unit ? ` (${d.item.unit})` : ""}`
          : undefined,
        description: d.specifications || dbItem?.description || "",
        unit: d.unit || dbItem?.unit || "",
        qty: calculatedBaseQty,
        packageQty: pkgQty,
        unitPrice: Number(d.estimatedPrice || dbItem?.lastUnitPrice || 0),
      };
    });

    setRows(newRows);
    setShowPrModal(false);
    setSuccessMsg(
      `Pulled ${chosenDetails.length} item${chosenDetails.length === 1 ? "" : "s"} from PR ${selectedPrForImport.prNumber} (${selectedPrForImport.department}). Please select a Supplier and verify the prices.`
    );
  }

  const displaySuggestedPo = (() => {
    if (!suggestedPoNumber) return "1162/SRI/PUD/IX/2026";
    if (!poDate) return suggestedPoNumber;

    const d = new Date(poDate);
    if (isNaN(d.getTime())) return suggestedPoNumber;
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const romanMonth =
      ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][month - 1] || "I";

    const parts = suggestedPoNumber.split("/");
    const origSeq = parts[0] || "1162";
    const origYear = parts[parts.length - 1] || "2026";

    if (String(year) === origYear) {
      return `${origSeq}/SRI/PUD/${romanMonth}/${year}`;
    }
    return `0001/SRI/PUD/${romanMonth}/${year}`;
  })();

  const deptOptions = (
    departments && departments.length > 0
      ? departments
      : DEFAULT_DEPTS.map((d, i) => ({ id: String(i), code: d, name: d }))
  ).map((d) => ({
    value: d.name,
    label: d.name,
  }));

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);
  const supplierItemIdSet = new Set(supplierId ? (supplierItemMap[supplierId] ?? []) : []);
  const supplierItems = supplierId ? items.filter((it) => supplierItemIdSet.has(it.id)) : [];
  const activeItems = showAllItems ? items : supplierId ? supplierItems : [];

  function handleDepartmentsChange(nextDepts: string[]) {
    setSelectedDepts(nextDepts);
    if (nextDepts.length === 1) {
      setWarehouseId(resolveAutoWarehouseId(nextDepts[0], warehouses));
      setShowMultiDeptWarehouseDialog(false);
    } else if (nextDepts.length >= 2) {
      setWarehouseId("");
      setShowMultiDeptWarehouseDialog(true);
    } else {
      setShowMultiDeptWarehouseDialog(false);
    }
  }

  function handleSupplierChange(newSupplierId: string) {
    setSupplierId(newSupplierId);
    setShowAllItems(false);
    setManualFormatOverride(null);
    const nextAllowed = new Set(newSupplierId ? (supplierItemMap[newSupplierId] ?? []) : []);
    setRows((prev) =>
      prev.map((row) => {
        if (
          row.prDetailId ||
          !row.itemId ||
          isPendingNewItemId(row.itemId) ||
          nextAllowed.has(row.itemId)
        ) {
          return row;
        }
        return {
          ...row,
          itemId: "",
          description: "",
          partNo: "",
          manufacturer: "",
          unit: "",
          qty: "",
          packageQty: "",
          unitPrice: 0,
        };
      })
    );
  }

  const isToyotaTsusho = Boolean(
    selectedSupplier?.name &&
      (selectedSupplier.name.toUpperCase().includes("TOYOTA TSUSHO") ||
        selectedSupplier.name.toUpperCase().includes("TOYOTA TSUSHO CORPORATION"))
  );
  const isSakaeRiken = Boolean(
    selectedSupplier?.name && selectedSupplier.name.toUpperCase().includes("SAKAE RIKEN")
  );
  const isJpySupplier = isSakaeRiken || isToyotaTsusho;
  const currencySymbol = isJpySupplier ? "¥" : "Rp";

  const autoFormatMode: "SIMPLE" | "PACKAGING" | "TOYOTA_TSUSHO" = isToyotaTsusho
    ? "TOYOTA_TSUSHO"
    : (supplierId && supplierItems.some((it) => it.packageSize && Number(it.packageSize) > 1)) ||
        rows.some((r) => {
          if (!r.itemId) return false;
          const it = items.find((m) => m.id === r.itemId);
          return Boolean(it?.packageSize && Number(it.packageSize) > 1);
        })
      ? "PACKAGING"
      : "SIMPLE";

  const formatMode: "SIMPLE" | "PACKAGING" | "TOYOTA_TSUSHO" = isToyotaTsusho
    ? "TOYOTA_TSUSHO"
    : (manualFormatOverride ?? autoFormatMode);

  const formatModeRef = useRef(formatMode);
  formatModeRef.current = formatMode;

  const focusItemRow = useCallback((idx: number) => {
    setActiveRowIndex(idx);
    setPendingFocusRow(idx);
    const input = itemSelectContainerRefs.current[idx]?.querySelector<HTMLInputElement>(
      "input:not([type='hidden'])"
    );
    if (input) {
      requestAnimationFrame(() => input.focus());
    }
  }, []);

  const addRow = useCallback(
    (focusNew = false) => {
      if (focusNew) {
        shouldFocusNewRowRef.current = true;
      }
      setRows((r) => [...r, createEmptyRow(isToyotaTsusho ? "pcs" : "")]);
    },
    [isToyotaTsusho]
  );

  useEffect(() => {
    if (shouldFocusNewRowRef.current) {
      shouldFocusNewRowRef.current = false;
      const newIdx = rows.length - 1;
      setActiveRowIndex(newIdx);
      setPendingFocusRow(newIdx);
    }
  }, [rows.length]);

  useEffect(() => {
    if (pendingFocusRow === null) return;
    const timer = setTimeout(() => setPendingFocusRow(null), 50);
    return () => clearTimeout(timer);
  }, [pendingFocusRow]);

  const removeRowAndFocus = useCallback(
    (index: number) => {
      const currentRows = rowsRef.current;
      if (currentRows.length <= 1) {
        setRows([createEmptyRow(isToyotaTsusho ? "pcs" : "")]);
        setPendingDeleteRow(null);
        setActiveRowIndex(0);
        focusItemRow(0);
        return;
      }
      setRows((prev) => prev.filter((_, idx) => idx !== index));
      setPendingDeleteRow(null);
      const nextFocusIdx = Math.max(0, index - 1);
      setActiveRowIndex(nextFocusIdx);
      setPendingFocusRow(nextFocusIdx);
    },
    [focusItemRow, isToyotaTsusho]
  );

  const requestDeleteRow = useCallback(
    (index: number) => {
      const targetRow = rowsRef.current[index];
      if (!targetRow) return;
      if (rowsRef.current.length <= 1 && !isRowFilled(targetRow)) return;

      if (isRowFilled(targetRow)) {
        setPendingDeleteRow(index);
      } else {
        removeRowAndFocus(index);
      }
    },
    [removeRowAndFocus]
  );

  const confirmMergeDuplicate = useCallback(() => {
    if (!duplicatePrompt) return;
    const { sourceIndex, existingIndex, itemId } = duplicatePrompt;
    const matched = items.find((it) => it.id === itemId);
    const pkgSize = matched?.packageSize ? Number(matched.packageSize) : null;
    const hasPkg = Boolean(pkgSize && pkgSize > 1);
    const currentRows = rowsRef.current;
    const willRemoveSource = currentRows.length > 1;
    const targetFocusIndex =
      willRemoveSource && sourceIndex < existingIndex ? existingIndex - 1 : existingIndex;

    setRows((prev) => {
      const updated = prev.map((row, idx) => {
        if (idx !== existingIndex) return row;
        if (hasPkg && pkgSize) {
          const basePkgQty =
            Number(row.packageQty) ||
            (Number(row.qty) > 0 ? Math.ceil(Number(row.qty) / pkgSize) : 0);
          const nextPkgQty = basePkgQty + 1;
          return {
            ...row,
            packageQty: nextPkgQty,
            qty: Math.round(nextPkgQty * pkgSize),
          };
        }
        const nextQty = (Number(row.qty) || 0) + 1;
        return {
          ...row,
          qty: nextQty,
          packageQty: nextQty,
        };
      });

      if (updated.length <= 1) {
        return updated;
      }
      return updated.filter((_, idx) => idx !== sourceIndex);
    });

    setDuplicatePrompt(null);
    setActiveRowIndex(targetFocusIndex);

    setTimeout(() => {
      if (formatModeRef.current === "PACKAGING" && pkgSize && pkgSize > 0) {
        focusElement(packageQtyRefs.current[targetFocusIndex]);
      } else {
        focusElement(qtyRefs.current[targetFocusIndex]);
      }
    }, 30);
  }, [duplicatePrompt, items]);

  const cancelDuplicatePrompt = useCallback(() => {
    if (!duplicatePrompt) return;
    const { sourceIndex } = duplicatePrompt;
    setDuplicatePrompt(null);
    setTimeout(() => {
      focusItemRow(sourceIndex);
    }, 30);
  }, [duplicatePrompt, focusItemRow]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (submitting || showPrModal) return;

      if (duplicatePrompt !== null) {
        if (e.key === "Escape") {
          e.preventDefault();
          cancelDuplicatePrompt();
        } else if (e.key === "Enter") {
          e.preventDefault();
          confirmMergeDuplicate();
        }
        return;
      }

      if (pendingDeleteRow !== null) {
        if (e.key === "Escape") {
          e.preventDefault();
          setPendingDeleteRow(null);
        } else if (e.key === "Enter") {
          e.preventDefault();
          removeRowAndFocus(pendingDeleteRow);
        }
        return;
      }

      if (e.altKey && e.key === "Enter") {
        e.preventDefault();
        addRow(true);
      } else if (e.altKey && (e.key === "Backspace" || e.key === "Delete")) {
        e.preventDefault();
        const currentLen = rowsRef.current.length;
        const targetIdx =
          activeRowRef.current !== null && activeRowRef.current < currentLen
            ? activeRowRef.current
            : currentLen - 1;
        requestDeleteRow(targetIdx);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        submitPoRef.current();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    addRow,
    cancelDuplicatePrompt,
    confirmMergeDuplicate,
    duplicatePrompt,
    pendingDeleteRow,
    removeRowAndFocus,
    requestDeleteRow,
    showPrModal,
    submitting,
  ]);

  function updateRow(
    i: number,
    key:
      | "itemId"
      | "description"
      | "partNo"
      | "manufacturer"
      | "unit"
      | "qty"
      | "packageQty"
      | "unitPrice",
    value: string | number
  ) {
    if (key === "itemId") {
      const nextItemId = String(value);
      if (nextItemId) {
        const existingIndex = rowsRef.current.findIndex(
          (r, idx) => idx !== i && r.itemId === nextItemId
        );
        if (existingIndex !== -1) {
          duplicateDetectedRef.current = true;
          const matched = items.find((it) => it.id === nextItemId);
          const pkgSize = matched?.packageSize ? Number(matched.packageSize) : null;
          const hasPkg = Boolean(pkgSize && pkgSize > 1);
          const pkgUnit = matched?.packageUnit || "Package";
          const baseUnit = matched?.unit || (isToyotaTsusho ? "pcs" : "kg");
          const existingRow = rowsRef.current[existingIndex];
          const existingQty = Number(existingRow?.qty) || 0;
          const existingPkgQty =
            Number(existingRow?.packageQty) ||
            (hasPkg && pkgSize ? Math.ceil(existingQty / pkgSize) : 0);

          const existingQtyDisplay = hasPkg
            ? `${existingPkgQty} ${pkgUnit} (${existingQty} ${baseUnit})`
            : `${existingQty} ${existingRow?.unit || baseUnit}`;
          const incrementDisplay =
            hasPkg && pkgSize ? `+1 ${pkgUnit} (+${pkgSize} ${baseUnit})` : `+1 ${baseUnit}`;

          setDuplicatePrompt({
            sourceIndex: i,
            existingIndex,
            itemId: nextItemId,
            itemLabel: matched ? `${matched.code} - ${matched.name}` : nextItemId,
            existingQtyDisplay,
            incrementDisplay,
          });
          return;
        }
      }
      lastSelectedItemIdRef.current[i] = nextItemId;
    }

    setRows((r) =>
      r.map((row, idx) => {
        if (idx !== i) return row;
        if (key === "description") return { ...row, description: String(value) };
        if (key === "partNo") return { ...row, partNo: String(value) };
        if (key === "manufacturer") return { ...row, manufacturer: String(value) };
        if (key === "unit") return { ...row, unit: String(value) };

        const currentItem = items.find((it) => it.id === (key === "itemId" ? value : row.itemId));
        const pkgSize = currentItem?.packageSize ? Number(currentItem.packageSize) : null;
        const hasPackaging = Boolean(pkgSize && pkgSize > 0);

        if (key === "itemId") {
          const nextId = String(value);
          if (isPendingNewItemId(nextId)) {
            return { ...row, itemId: nextId };
          }
          const matched = items.find((it) => it.id === nextId);
          const mPkgSize = matched?.packageSize ? Number(matched.packageSize) : null;
          const mHasPkg = Boolean(mPkgSize && mPkgSize > 0);
          return {
            ...row,
            itemId: nextId,
            customItemName: undefined,
            prItemLabel: undefined,
            description: matched?.description || "",
            partNo: row.partNo || (matched?.code && !matched.code.startsWith("ITM-") ? matched.code : ""),
            unit: matched?.unit || (isToyotaTsusho ? "pcs" : "kg"),
            unitPrice: matched?.lastUnitPrice ?? 0,
            packageQty: mHasPkg ? 1 : "",
            qty: mHasPkg ? mPkgSize! : 1,
          };
        }

        if (key === "packageQty") {
          if (value === "") {
            return { ...row, packageQty: "", qty: "" };
          }
          const pkgQ = Math.max(0, Number(value) || 0);
          const calculatedBaseQty = hasPackaging ? Math.round(pkgQ * (pkgSize || 1)) : pkgQ;
          return {
            ...row,
            packageQty: pkgQ,
            qty: calculatedBaseQty,
          };
        }

        if (key === "qty") {
          if (hasPackaging && formatModeRef.current === "PACKAGING") {
            return row;
          }
          if (value === "") {
            return { ...row, qty: "", packageQty: "" };
          }
          const baseQ = Math.max(0, Number(value) || 0);
          const syncedPkgQty = hasPackaging && pkgSize ? Math.ceil(baseQ / pkgSize) : baseQ;
          return {
            ...row,
            qty: baseQ,
            packageQty: syncedPkgQty,
          };
        }

        if (key === "unitPrice") {
          return {
            ...row,
            unitPrice: value === "" ? "" : String(value),
          };
        }

        return row;
      })
    );
  }

  function handleSelectItemComplete(idx: number) {
    if (duplicateDetectedRef.current) {
      duplicateDetectedRef.current = false;
      return;
    }

    const mode = formatModeRef.current;
    if (mode === "TOYOTA_TSUSHO") {
      focusElement(partNoRefs.current[idx]);
      return;
    }
    if (mode === "SIMPLE") {
      focusElement(descriptionRefs.current[idx]);
      return;
    }

    const selectedId = lastSelectedItemIdRef.current[idx] ?? rowsRef.current[idx]?.itemId;
    const matched = items.find((it) => it.id === selectedId);
    const hasPkg = Boolean(matched?.packageSize && Number(matched.packageSize) > 0);

    if (hasPkg) {
      focusElement(packageQtyRefs.current[idx]);
    } else {
      focusElement(qtyRefs.current[idx]);
    }
  }

  const rawSubtotal = rows.reduce(
    (s, r) => s + (Number(r.qty) || 0) * (Number(r.unitPrice) || 0),
    0
  );
  const subtotal = isJpySupplier ? Math.round(rawSubtotal) : rawSubtotal;
  const vatAmount = includeVat ? Math.round(subtotal * 0.11) : 0;
  const grandTotal = isJpySupplier ? Math.round(subtotal + vatAmount) : subtotal + vatAmount;

  const formatMoney = (val: number) => {
    const cleanVal = isJpySupplier ? Math.round(val * 10000) / 10000 : val;
    return `${currencySymbol} ${formatAccountingNumber(cleanVal, 2)}`;
  };

  const terbilangText = isJpySupplier
    ? `${numberToWordsEn(grandTotal)} Japanese Yen`
    : formatAmountInWords(grandTotal);

  const priceChangedCount = rows.filter((r) => {
    if (!r.itemId) return false;
    const it = items.find((item) => item.id === r.itemId);
    const masterPrice = it?.lastUnitPrice ?? 0;
    const currentPrice = Number(r.unitPrice) || 0;
    return currentPrice > 0 && Math.abs(currentPrice - masterPrice) > 0.01;
  }).length;

  function populateFromParsedData(data: any, fileName?: string) {
    if (data.poNumber) {
      setPoNumber(data.poNumber);
    }
    if (data.poDate) {
      const parsedD = new Date(data.poDate);
      if (!isNaN(parsedD.getTime())) {
        setPoDate(parsedD.toISOString().split("T")[0]);
      }
    }
    if (data.matchedSupplierId) {
      setSupplierId(data.matchedSupplierId);
    }

    if (data.matchedWarehouseId) {
      setWarehouseId(data.matchedWarehouseId);
    } else {
      const destArea = (data.destinationArea || "").toUpperCase();
      const searchWh = `${destArea} ${data.department || ""} ${data.purposeProject || ""} ${
        fileName || ""
      }`.toUpperCase();
      if (
        searchWh.includes("PLANT 2") ||
        searchWh.includes("PAINTING 2") ||
        searchWh.includes("PLAN 2") ||
        searchWh.includes("PLANT2")
      ) {
        const w2 = warehouses.find(
          (w) =>
            (w.code ? w.code.toUpperCase().includes("PLANT2") : false) ||
            w.name.toUpperCase().includes("PLANT 2")
        );
        if (w2) setWarehouseId(w2.id);
      } else if (
        searchWh.includes("PLANT 1") ||
        searchWh.includes("PAINTING 1") ||
        searchWh.includes("PLAN 1") ||
        searchWh.includes("PLANT1") ||
        searchWh.includes("PAINT")
      ) {
        const w1 = warehouses.find(
          (w) =>
            (w.code ? w.code.toUpperCase().includes("PLANT1") : false) ||
            w.name.toUpperCase().includes("PLANT 1")
        );
        if (w1) setWarehouseId(w1.id);
      } else if (
        searchWh.includes("PPIC") ||
        searchWh.includes("CHILDPART") ||
        searchWh.includes("CHILD PART") ||
        searchWh.includes("ASSEMBLY") ||
        searchWh.includes("ASSY") ||
        searchWh.includes("LOGISTIC")
      ) {
        const whPpic = warehouses.find(
          (w) =>
            (w.code ? w.code.toUpperCase().includes("PPIC") : false) ||
            w.name.toUpperCase().includes("CHILDPART") ||
            w.name.toUpperCase().includes("CHILD PART") ||
            w.name.toUpperCase().includes("PPIC")
        );
        if (whPpic) setWarehouseId(whPpic.id);
      } else if (searchWh.includes("PREPARATION") || searchWh.includes("PREP")) {
        const prep = warehouses.find(
          (w) =>
            (w.code ? w.code.toUpperCase().includes("PREP") : false) ||
            w.name.toUpperCase().includes("PREPARATION")
        );
        if (prep) setWarehouseId(prep.id);
      }
    }

    const resolvedDepts: string[] = [];
    if (data.department) {
      const splitted = String(data.department)
        .split(/[,/;&\n]+/)
        .map((d) => d.trim())
        .filter(Boolean);

      for (const inputDept of splitted) {
        const normInput = inputDept.toLowerCase().replace(/\s+/g, " ");

        const exact = deptOptions.find(
          (opt) => opt.value.toLowerCase() === normInput || opt.label.toLowerCase() === normInput
        );
        if (exact) {
          if (!resolvedDepts.includes(exact.value)) resolvedDepts.push(exact.value);
          continue;
        }

        if (normInput.includes("ppic")) {
          const ppic = deptOptions.find(
            (opt) =>
              opt.value.toLowerCase().includes("planning") ||
              opt.value.toLowerCase().includes("ppic")
          );
          if (ppic && !resolvedDepts.includes(ppic.value)) resolvedDepts.push(ppic.value);
          continue;
        }
        if (normInput.includes("mold") || normInput.includes("mould")) {
          const mold = deptOptions.find(
            (opt) =>
              opt.value.toLowerCase().includes("mould") || opt.value.toLowerCase().includes("mold")
          );
          if (mold && !resolvedDepts.includes(mold.value)) resolvedDepts.push(mold.value);
          continue;
        }
        if (normInput.includes("logistic") || normInput.includes("gudang")) {
          const wh = deptOptions.find(
            (opt) =>
              opt.value.toLowerCase().includes("logistic") ||
              opt.value.toLowerCase().includes("warehouse")
          );
          if (wh && !resolvedDepts.includes(wh.value)) resolvedDepts.push(wh.value);
          continue;
        }
        if (normInput.includes("assembly") || normInput.includes("assy")) {
          const assy = deptOptions.find((opt) => opt.value.toLowerCase().includes("assembly"));
          if (assy && !resolvedDepts.includes(assy.value)) resolvedDepts.push(assy.value);
          continue;
        }
        if (normInput.includes("plant 1") || normInput.includes("painting 1")) {
          const p1 = deptOptions.find((opt) => opt.value.toLowerCase().includes("plant 1"));
          if (p1 && !resolvedDepts.includes(p1.value)) resolvedDepts.push(p1.value);
          continue;
        }
        if (normInput.includes("plant 2") || normInput.includes("painting 2")) {
          const p2 = deptOptions.find((opt) => opt.value.toLowerCase().includes("plant 2"));
          if (p2 && !resolvedDepts.includes(p2.value)) resolvedDepts.push(p2.value);
          continue;
        }
        if (normInput.includes("paint")) {
          const p = deptOptions.find((opt) => opt.value.toLowerCase().includes("paint"));
          if (p && !resolvedDepts.includes(p.value)) resolvedDepts.push(p.value);
          continue;
        }
        if (normInput.includes("prep")) {
          const prep = deptOptions.find((opt) => opt.value.toLowerCase().includes("preparation"));
          if (prep && !resolvedDepts.includes(prep.value)) resolvedDepts.push(prep.value);
          continue;
        }

        const partial = deptOptions.find((opt) => {
          const optNorm = opt.value.toLowerCase();
          return optNorm.includes(normInput) || normInput.includes(optNorm);
        });
        if (partial) {
          if (!resolvedDepts.includes(partial.value)) resolvedDepts.push(partial.value);
          continue;
        }

        resolvedDepts.push(inputDept);
      }
    }

    if (resolvedDepts.length === 0 && fileName) {
      const fileNameUpper = fileName.toUpperCase();
      if (fileNameUpper.includes("PLANT 1")) {
        const p1 = deptOptions.find((opt) => opt.value.toLowerCase().includes("plant 1"));
        if (p1) resolvedDepts.push(p1.value);
      } else if (fileNameUpper.includes("PLANT 2")) {
        const p2 = deptOptions.find((opt) => opt.value.toLowerCase().includes("plant 2"));
        if (p2) resolvedDepts.push(p2.value);
      }
    }
    if (resolvedDepts.length > 0) {
      setSelectedDepts(resolvedDepts);
    }

    if (data.purposeProject) {
      setPurposeProject(data.purposeProject);
    }
    if (data.deliveryDateType) {
      setDeliveryDateType(data.deliveryDateType);
    }
    if (data.expectedDelivery) {
      setExpectedDelivery(data.expectedDelivery);
    }
    if (data.notes) {
      setNotes(data.notes);
    }

    const validItems = (data.items || []).filter((it: any) => Number(it.qty) > 0);
    if (validItems.length > 0) {
      let matchedCount = 0;
      const batchStamp = Date.now();
      const newRows: PoRow[] = validItems.map((it: any, rowIdx: number) => {
        const matchedDbItem = it.itemId ? items.find((item) => item.id === it.itemId) : null;
        if (matchedDbItem) matchedCount++;
        const pkgSize = matchedDbItem?.packageSize ? Number(matchedDbItem.packageSize) : null;
        const rawQty = Number(it.qty) || 1;
        const pkgQty = pkgSize && pkgSize > 0 ? Math.ceil(rawQty / pkgSize) : 1;
        const calculatedBaseQty = pkgSize && pkgSize > 0 ? pkgQty * pkgSize : rawQty;
        const excelName = (it.description || it.partNo || "").trim();
        const isUnmatchedExcelItem = !matchedDbItem && Boolean(excelName);

        return {
          itemId: matchedDbItem
            ? matchedDbItem.id
            : isUnmatchedExcelItem
              ? `NEW_EXCEL_ITEM:${batchStamp}-${rowIdx}`
              : "",
          customItemName: isUnmatchedExcelItem ? excelName : undefined,
          description: matchedDbItem
            ? it.description || matchedDbItem.description || ""
            : it.specification || "",
          partNo:
            it.partNo ||
            (matchedDbItem?.code && !matchedDbItem.code.startsWith("ITM-")
              ? matchedDbItem.code
              : ""),
          manufacturer: it.manufacturer || "",
          unit:
            it.unit ||
            matchedDbItem?.unit ||
            (it.partNo || it.manufacturer ? "pcs" : "Pcs"),
          qty: calculatedBaseQty,
          packageQty: pkgQty,
          unitPrice: it.unitPrice > 0 ? it.unitPrice : matchedDbItem?.lastUnitPrice ?? 0,
        };
      });
      setRows(newRows);

      const unmatchedCount = validItems.length - matchedCount;
      setSuccessMsg(
        `Extracted ${validItems.length} active item${validItems.length === 1 ? "" : "s"} from Excel file${
          fileName ? ` (${fileName})` : ""
        }${data.poNumber ? ` (PO No: ${data.poNumber})` : ""}.${
          unmatchedCount > 0
            ? ` (${matchedCount} item(s) matched Master, ${unmatchedCount} new item(s) ready to be registered automatically to Master Items when PO is saved).`
            : " All items matched automatically!"
        }`
      );
    } else {
      setError("Excel file was read, but no item rows with Qty > 0 were found.");
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtracting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/parse-po-excel", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Failed to parse PO Excel file");
        setExtracting(false);
        return;
      }

      populateFromParsedData(data, file.name);
    } catch {
      setError("An error occurred while processing the Excel file.");
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function submitPo() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    if (!supplierId) {
      setError("Supplier is required");
      setSubmitting(false);
      return;
    }

    if (!warehouseId) {
      setError("Destination Warehouse is required");
      setSubmitting(false);
      return;
    }

    if (!poDate) {
      setError("PO Date is required");
      setSubmitting(false);
      return;
    }

    const details = rows
      .filter((r) => (r.itemId || r.customItemName?.trim()) && Number(r.qty) > 0)
      .map((r) => {
        const isNewCustom = isPendingNewItemId(r.itemId);
        return {
          itemId: isNewCustom ? "" : r.itemId,
          customItemName: isNewCustom ? r.customItemName?.trim() : undefined,
          description: r.description?.trim() || undefined,
          partNo: r.partNo || undefined,
          manufacturer: r.manufacturer || undefined,
          unit: r.unit || undefined,
          qty: Math.max(1, Number(r.qty) || 1),
          unitPrice: Math.max(0, Number(r.unitPrice) || 0),
          prDetailId: r.prDetailId || undefined,
        };
      });

    if (details.length === 0) {
      setError("At least one item with a valid order quantity must be selected");
      setSubmitting(false);
      return;
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.itemId || isPendingNewItemId(r.itemId) || Number(r.qty) <= 0) continue;
      const dbItem = items.find((it) => it.id === r.itemId);
      if (!dbItem || !dbItem.packageSize || Number(dbItem.packageSize) <= 1) continue;
      const rowUnit = (r.unit || dbItem.unit || "").trim().toLowerCase();
      const pkgUnit = (dbItem.packageUnit || "").trim().toLowerCase();
      if (pkgUnit && rowUnit === pkgUnit) continue;
      const pkgCheck = validatePackagingQty(
        Number(r.qty),
        dbItem.packageSize,
        dbItem.packageUnit,
        r.unit || dbItem.unit
      );
      if (!pkgCheck.isValid) {
        setError(`Row #${i + 1} (${dbItem.code} - ${dbItem.name}): ${pkgCheck.message}`);
        setSubmitting(false);
        return;
      }
    }

    const fd = new FormData();
    if (linkedPrId) {
      fd.set("purchaseRequestId", linkedPrId);
    }
    fd.set("poNumber", poNumber.trim());
    fd.set("poDate", poDate);
    fd.set("supplierId", supplierId);
    fd.set("warehouseId", warehouseId);
    fd.set("department", selectedDepts.join(", "));
    fd.set("purposeProject", purposeProject.trim());
    fd.set("expectedDelivery", expectedDelivery);
    fd.set("deliveryDateType", deliveryDateType);
    fd.set("notes", notes.trim());
    fd.set("details", JSON.stringify(details));

    const res = await createPo(fd);
    if (res?.error) {
      setError(res.error);
      setSubmitting(false);
    } else if (res?.redirect) {
      if (res.poId && queuedQuotations.length > 0) {
        for (const q of queuedQuotations) {
          try {
            const qFd = new FormData();
            qFd.set("file", q.file);
            qFd.set("vendorName", q.vendorName);
            if (q.quotationNumber) qFd.set("quotationNumber", q.quotationNumber);
            if (q.totalAmount !== "") qFd.set("totalAmount", String(parseAccountingInput(q.totalAmount)));
            qFd.set("currency", isJpySupplier ? "JPY" : "IDR");
            qFd.set("isSelected", q.isSelected ? "true" : "false");
            if (q.notes) qFd.set("notes", q.notes);
            await fetch(`/api/purchase-orders/${res.poId}/quotations`, {
              method: "POST",
              body: qFd,
            });
          } catch (uploadErr) {
            console.error("Failed to upload comparative quotation:", uploadErr);
          }
        }
      }
      router.push(res.redirect);
    }
  }

  submitPoRef.current = submitPo;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await submitPo();
  }

  const itemOptions = activeItems.map((it) => ({
    value: it.id,
    label: `${it.code} — ${it.name}${it.unit ? ` (${it.unit})` : ""}`,
  }));

  function getRowItemOptions(row: PoRow) {
    const currentItemId = row.itemId;
    if (!currentItemId) {
      return itemOptions;
    }
    if (isPendingNewItemId(currentItemId) && row.customItemName) {
      return [
        {
          value: currentItemId,
          label: `${row.customItemName}${row.unit ? ` (${row.unit})` : ""}`,
        },
        ...itemOptions,
      ];
    }
    if (activeItems.some((it) => it.id === currentItemId)) {
      return itemOptions;
    }
    const current = items.find((it) => it.id === currentItemId);
    if (current) {
      return [
        {
          value: current.id,
          label: `${current.code} — ${current.name}${current.unit ? ` (${current.unit})` : ""}`,
        },
        ...itemOptions,
      ];
    }
    if (row.prItemLabel) {
      return [
        {
          value: currentItemId,
          label: row.prItemLabel,
        },
        ...itemOptions,
      ];
    }
    return itemOptions;
  }

  return (
    <form className="space-y-6" onSubmit={onSubmit}>
      {/* Hidden input untuk Upload Excel PO */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx, .xls"
        onChange={handleFileUpload}
        className="hidden"
        id="excel-po-deck-upload"
      />

      {/* ─── PAGE HEADER ROW (Gaya Buat PR + 2 Aksi Cepat PO) ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/purchasing/purchase-orders">
            <button
              type="button"
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition cursor-pointer"
              title="Back to PO List"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              Create New Purchase Order
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Complete supplier details, PO number, and the list of items to order
            </p>
          </div>
        </div>

        {/* 2 Pintasan Cepat: Tarik dari PR & Upload Excel */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openPrSelectorModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/15 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Pull from PR</span>
            {prCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                {prCount} Ready
              </span>
            )}
          </button>

          <label
            htmlFor="excel-po-deck-upload"
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer ${
              extracting ? "opacity-50 pointer-events-none" : ""
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{extracting ? "Extracting Excel..." : "Upload Excel"}</span>
            <Upload className="w-3.5 h-3.5 text-muted-foreground" />
          </label>
        </div>
      </div>

      {/* ─── BANNER KETERHUBUNGAN DENGAN PURCHASE REQUEST ─── */}
      {linkedPrId && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xs">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <div className="font-bold text-foreground">
                Linked to Purchase Request: {linkedPrNumber || linkedPrId}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Department and items have been loaded from the approved PR. Once this PO is saved, the PR item statuses will update automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (confirm("Unlink this Purchase Request?")) {
                setLinkedPrId("");
                setLinkedPrNumber("");
              }
            }}
            className="text-xs text-indigo-700 dark:text-indigo-300 hover:underline font-semibold shrink-0 cursor-pointer self-start sm:self-center"
          >
            Unlink PR
          </button>
        </div>
      )}

      {/* ─── ALERT STATUS ─── */}
      {successMsg && (
        <div
          className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5"
          role="alert"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div
          className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* ─── CARD 1: INFORMASI PURCHASE ORDER ─── */}
      <div className="bg-card rounded-2xl border border-border shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <FileText className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-bold text-foreground">Purchase Order Information</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Supplier (TO) */}
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-foreground">
              Supplier (TO) <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
              value={supplierId}
              onChange={handleSupplierChange}
              placeholder="Select Supplier..."
              searchPlaceholder="Search supplier name..."
            />
            {selectedSupplier && (
              <div className="bg-muted/40 border border-border rounded-xl px-3.5 py-2 text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong className="text-foreground">Address:</strong>{" "}
                  {selectedSupplier.address || "-"}
                </span>
                <span>
                  <strong className="text-foreground">Phone:</strong>{" "}
                  {selectedSupplier.phone || "-"}
                </span>
                <span>
                  <strong className="text-foreground">Attn:</strong>{" "}
                  {selectedSupplier.contactPerson || "-"}
                </span>
              </div>
            )}
          </div>

          {/* Gudang Tujuan / Ship To */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-foreground">
              Destination Warehouse / Ship To <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
              value={warehouseId}
              onChange={setWarehouseId}
              placeholder="Select Warehouse..."
              searchPlaceholder="Search warehouse..."
            />
            {!warehouseId && selectedDepts.length >= 2 ? (
              <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Multiple departments selected. Please select the Destination Warehouse manually.
              </p>
            ) : !warehouseId ? (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                Receiving location is required
              </p>
            ) : null}
          </div>

          {/* Nomor PO */}
          <div className="space-y-1.5">
            <div className="min-h-7 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-foreground">PO Number</label>
              {suggestedPoNumber && poNumber !== displaySuggestedPo && (
                <button
                  type="button"
                  onClick={() => setPoNumber(displaySuggestedPo)}
                  className="text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                >
                  Use Suggestion
                </button>
              )}
            </div>
            <input
              type="text"
              name="poNumber"
              className={`${inputBaseClass} font-mono font-semibold`}
              placeholder={`Auto: ${displaySuggestedPo}`}
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              {poNumber ? "Using manual number" : `Blank = automatic (${displaySuggestedPo})`}
            </p>
          </div>

          {/* Tanggal PO */}
          <div className="space-y-1.5">
            <div className="min-h-7 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-foreground">
                PO Date <span className="text-rose-500">*</span>
              </label>
            </div>
            <input
              type="date"
              name="poDate"
              className={`${inputBaseClass} font-medium ${
                !poDate ? "border-amber-500/60" : ""
              }`}
              value={poDate}
              onChange={(e) => setPoDate(e.target.value)}
              required
            />
            {!poDate && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                PO issue date is required
              </p>
            )}
          </div>

          {/* Target Pengiriman */}
          <div className="space-y-1.5">
            <div className="min-h-7 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-foreground">
                Target Delivery
              </label>
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryDateType("DATE");
                    setExpectedDelivery("");
                  }}
                  className={`px-2 py-0.5 rounded-md font-medium transition cursor-pointer ${
                    deliveryDateType === "DATE"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Exact Date
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryDateType("MONTH");
                    setExpectedDelivery("");
                  }}
                  className={`px-2 py-0.5 rounded-md font-medium transition cursor-pointer ${
                    deliveryDateType === "MONTH"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Month Period
                </button>
              </div>
            </div>
            {deliveryDateType === "DATE" ? (
              <input
                type="date"
                name="expectedDelivery"
                className={inputBaseClass}
                value={expectedDelivery}
                onChange={(e) => setExpectedDelivery(e.target.value)}
              />
            ) : (
              <input
                type="month"
                name="expectedDelivery"
                className={inputBaseClass}
                value={expectedDelivery}
                onChange={(e) => setExpectedDelivery(e.target.value)}
              />
            )}
          </div>

          {/* Departemen Pemakai */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              Requesting Department
            </label>
            <MultiSelect
              options={deptOptions}
              values={selectedDepts}
              onChange={handleDepartmentsChange}
              placeholder="Select department..."
              searchPlaceholder="Type department name..."
              name="department"
            />
            <p className="text-[11px] text-muted-foreground">
              Multiple departments can be selected
            </p>
          </div>

          {/* Keperluan / Proyek */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              Purpose / Project
            </label>
            <input
              type="text"
              name="purposeProject"
              className={inputBaseClass}
              placeholder="e.g. Additional Order / Painting Equipment"
              value={purposeProject}
              onChange={(e) => setPurposeProject(e.target.value)}
            />
          </div>

          {/* Quotation / Catatan */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              Quotation / Remarks
            </label>
            <input
              type="text"
              name="notes"
              className={inputBaseClass}
              placeholder="Supplier quotation no. or additional instructions..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ─── CARD 2: DAFTAR BARANG YANG DIPESAN ─── */}
      <div className="bg-card rounded-2xl border border-border shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">Ordered Items</h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground">
                {rows.length} {rows.length === 1 ? "Row" : "Rows"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium">
                  Enter
                </kbd>
                <span>Next column</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium">
                  Alt+Enter
                </kbd>
                <span>Add row</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium">
                  Alt+⌫
                </kbd>
                <span>Delete row</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium">
                  Ctrl+Enter
                </kbd>
                <span>Save PO</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {!isToyotaTsusho && (
              <div className="inline-flex items-center gap-1.5">
                <div className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setManualFormatOverride(autoFormatMode === "SIMPLE" ? null : "SIMPLE")
                    }
                    className={`px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                      formatMode === "SIMPLE"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Simple Format
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setManualFormatOverride(autoFormatMode === "PACKAGING" ? null : "PACKAGING")
                    }
                    className={`px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                      formatMode === "PACKAGING"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Packaging Format
                  </button>
                </div>
                {manualFormatOverride === null && supplierId && (
                  <span className="hidden md:inline-block text-[10px] text-muted-foreground">
                    Auto
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => addRow(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-primary" />
              <span>Add Row</span>
            </button>
          </div>
        </div>

        {/* Supplier Item Filter Bar */}
        {!supplierId ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
            Select a supplier in the PO Information card first to view items for that supplier.
          </div>
        ) : (
          <div className="bg-muted/40 border border-border rounded-xl px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">
              {showAllItems
                ? `Showing all ${items.length} master items (supplier filter off)`
                : supplierItems.length > 0
                ? `Showing ${supplierItems.length} items for ${selectedSupplier?.name}`
                : `No item history yet for ${selectedSupplier?.name}.`}
            </span>
            <button
              type="button"
              onClick={() => setShowAllItems((v) => !v)}
              className="font-semibold text-primary hover:underline cursor-pointer shrink-0"
            >
              {showAllItems
                ? `Filter Supplier Items (${supplierItems.length})`
                : `Show All Items (${items.length})`}
            </button>
          </div>
        )}

        {/* Items Table */}
        <div className="rounded-xl border border-border overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-muted/50 text-muted-foreground text-[11px] uppercase tracking-wider border-b border-border">
              {formatMode === "TOYOTA_TSUSHO" ? (
                <tr>
                  <th className="p-3 w-10 text-center">#</th>
                  <th className="p-3 text-left min-w-[230px]">Item</th>
                  <th className="p-3 text-left min-w-[130px]">Part No.</th>
                  <th className="p-3 text-left min-w-[130px]">Manufacturer</th>
                  <th className="p-3 w-28 text-right">Qty</th>
                  <th className="p-3 w-20 text-center">Unit</th>
                  <th className="p-3 w-40 text-right">Unit Price ({currencySymbol})</th>
                  <th className="p-3 w-36 text-right">Subtotal ({currencySymbol})</th>
                  <th className="p-3 w-14 text-center">Action</th>
                </tr>
              ) : formatMode === "SIMPLE" ? (
                <tr>
                  <th className="p-3 w-10 text-center">#</th>
                  <th className="p-3 text-left min-w-[240px]">Item Name</th>
                  <th className="p-3 text-left min-w-[200px]">Description</th>
                  <th className="p-3 w-28 text-right">Qty</th>
                  <th className="p-3 w-24 text-center">Unit</th>
                  <th className="p-3 w-44 text-right">Unit Price ({currencySymbol})</th>
                  <th className="p-3 w-36 text-right">Subtotal ({currencySymbol})</th>
                  <th className="p-3 w-14 text-center">Action</th>
                </tr>
              ) : (
                <tr>
                  <th className="p-3 w-10 text-center">#</th>
                  <th className="p-3 text-left min-w-[260px]">Item (Code &amp; Name)</th>
                  <th className="p-3 text-left min-w-[160px]">Packaging</th>
                  <th className="p-3 w-28 text-right">Qty</th>
                  <th className="p-3 w-20 text-center">Unit</th>
                  <th className="p-3 w-44 text-right">Unit Price ({currencySymbol})</th>
                  <th className="p-3 w-36 text-right">Subtotal ({currencySymbol})</th>
                  <th className="p-3 w-14 text-center">Action</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {rows.map((row, idx) => {
                const currentItem = items.find((it) => it.id === row.itemId);
                const masterPrice = currentItem?.lastUnitPrice ?? 0;
                const currentPrice = Number(row.unitPrice) || 0;
                const isPriceDifferent =
                  currentPrice > 0 && Math.abs(currentPrice - masterPrice) > 0.01;
                const pkgSize = currentItem?.packageSize ? Number(currentItem.packageSize) : null;
                const pkgUnit = currentItem?.packageUnit || "Pail";
                const baseUnit = row.unit || currentItem?.unit || (isToyotaTsusho ? "pcs" : "kg");
                const hasPackaging = Boolean(pkgSize && pkgSize > 0 && !isToyotaTsusho);
                const rowAmount = (Number(row.qty) || 0) * currentPrice;
                const isActiveRow = activeRowIndex === idx;

                if (formatMode === "TOYOTA_TSUSHO") {
                  const isOrderingInPkgUnit =
                    Boolean(pkgUnit) &&
                    baseUnit.trim().toLowerCase() === pkgUnit.trim().toLowerCase();
                  const ttsPkgCheck =
                    !isOrderingInPkgUnit && pkgSize && pkgSize > 1
                      ? validatePackagingQty(
                          Number(row.qty) || 0,
                          pkgSize,
                          currentItem?.packageUnit,
                          baseUnit
                        )
                      : null;

                  return (
                    <tr
                      key={idx}
                      onFocusCapture={() => setActiveRowIndex(idx)}
                      onClick={() => setActiveRowIndex(idx)}
                      className={`transition-colors ${
                        isActiveRow ? "bg-primary/5" : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="p-2.5 text-center font-mono text-muted-foreground align-top">
                        <div className="h-[42px] flex items-center justify-center">{idx + 1}</div>
                      </td>
                      <td className="p-2.5 align-top">
                        <div
                          ref={(el) => {
                            itemSelectContainerRefs.current[idx] = el;
                          }}
                        >
                          <SearchableSelect
                            options={getRowItemOptions(row)}
                            value={row.itemId}
                            onChange={(val) => updateRow(idx, "itemId", val)}
                            autoFocus={pendingFocusRow === idx}
                            onSelectComplete={() => handleSelectItemComplete(idx)}
                            disabled={!supplierId && !showAllItems && !row.itemId}
                            placeholder={
                              !supplierId
                                ? "Select supplier first..."
                                : supplierItems.length > 0 || showAllItems
                                ? "Select item..."
                                : "No items for this supplier yet"
                            }
                            searchPlaceholder="Type code or name..."
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {row.prDetailId && (
                            <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                              From PR
                            </span>
                          )}
                          {row.customItemName && isPendingNewItemId(row.itemId) && (
                            <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              New Item (auto-added to Master)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            partNoRefs.current[idx] = el;
                          }}
                          type="text"
                          className={`${cellInputClass} font-mono`}
                          placeholder="e.g. 90179-06362"
                          value={row.partNo || ""}
                          onChange={(e) => updateRow(idx, "partNo", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              focusElement(manufacturerRefs.current[idx]);
                            }
                          }}
                        />
                      </td>
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            manufacturerRefs.current[idx] = el;
                          }}
                          type="text"
                          className={cellInputClass}
                          placeholder="e.g. Aoyama Japan"
                          value={row.manufacturer || ""}
                          onChange={(e) => updateRow(idx, "manufacturer", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              focusElement(qtyRefs.current[idx]);
                            }
                          }}
                        />
                      </td>
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            qtyRefs.current[idx] = el;
                          }}
                          name={`qty_${idx}`}
                          type="number"
                          min={ttsPkgCheck?.hasPackaging ? ttsPkgCheck.size : 1}
                          step={ttsPkgCheck?.hasPackaging ? ttsPkgCheck.size : 1}
                          className={`${cellInputClass} text-right font-bold ${
                            ttsPkgCheck && !ttsPkgCheck.isValid
                              ? "border-rose-500 text-rose-600 dark:text-rose-400"
                              : ""
                          }`}
                          placeholder="Qty"
                          value={row.qty}
                          onChange={(e) => updateRow(idx, "qty", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              ttsPkgCheck?.hasPackaging &&
                              (e.key === "ArrowUp" || e.key === "ArrowDown")
                            ) {
                              e.preventDefault();
                              updateRow(
                                idx,
                                "qty",
                                stepPackagingQty(
                                  Number(row.qty) || 0,
                                  ttsPkgCheck.size,
                                  e.key === "ArrowUp" ? "up" : "down"
                                )
                              );
                              return;
                            }
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              if (ttsPkgCheck && !ttsPkgCheck.isValid) return;
                              focusElement(unitRefs.current[idx]);
                            }
                          }}
                          required
                        />
                        {ttsPkgCheck?.hasPackaging && ttsPkgCheck.isValid && (
                          <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium text-right">
                            = {ttsPkgCheck.packs} {ttsPkgCheck.pkgUnit}
                          </p>
                        )}
                        {ttsPkgCheck?.hasPackaging && !ttsPkgCheck.isValid && (
                          <div className="mt-1 space-y-1 text-right">
                            <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Multiples of {ttsPkgCheck.size} {ttsPkgCheck.baseUnit}
                            </p>
                            <div className="flex flex-wrap justify-end gap-1">
                              {ttsPkgCheck.recommendations.map((rec) => (
                                <button
                                  key={rec.qty}
                                  type="button"
                                  onClick={() => updateRow(idx, "qty", rec.qty)}
                                  className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                                >
                                  {rec.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            unitRefs.current[idx] = el;
                          }}
                          type="text"
                          className={`${cellInputClass} text-center font-semibold uppercase`}
                          placeholder="pcs"
                          value={row.unit || "pcs"}
                          onChange={(e) => updateRow(idx, "unit", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              focusElement(unitPriceRefs.current[idx]);
                            }
                          }}
                        />
                      </td>
                      <td className="p-2.5 align-top">
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold">
                            {currencySymbol}
                          </span>
                          <input
                            ref={(el) => {
                              unitPriceRefs.current[idx] = el;
                            }}
                            name={`unitPrice_${idx}`}
                            type="text"
                            inputMode="decimal"
                            className={`${cellInputClass} text-right font-bold pl-8`}
                            placeholder="0"
                            value={formatAccountingInputValue(row.unitPrice)}
                            onChange={(e) =>
                              updateRow(idx, "unitPrice", parseAccountingInput(e.target.value))
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !e.shiftKey &&
                                !e.altKey &&
                                !e.ctrlKey &&
                                !e.metaKey
                              ) {
                                e.preventDefault();
                                if (idx === rows.length - 1) {
                                  addRow(true);
                                } else {
                                  focusItemRow(idx + 1);
                                }
                              }
                            }}
                          />
                        </div>
                      </td>
                      <td className="p-2.5 text-right align-top font-bold text-foreground whitespace-nowrap">
                        <div className="h-[42px] flex items-center justify-end text-sm">
                          {currencySymbol} {formatAccountingNumber(rowAmount, 2)}
                        </div>
                      </td>
                      <td className="p-2.5 text-center align-top">
                        <div className="h-[42px] flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => requestDeleteRow(idx)}
                            disabled={rows.length === 1 && !isRowFilled(row)}
                            className="p-2 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition disabled:opacity-25 cursor-pointer"
                            title="Delete row (Alt+Backspace)"
                          >
                            <Trash2 className="w-4 h-4 mx-auto" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (formatMode === "SIMPLE") {
                  const isOrderingInPkgUnit =
                    Boolean(pkgUnit) &&
                    baseUnit.trim().toLowerCase() === pkgUnit.trim().toLowerCase();
                  const simplePkgCheck =
                    !isOrderingInPkgUnit && pkgSize && pkgSize > 1
                      ? validatePackagingQty(
                          Number(row.qty) || 0,
                          pkgSize,
                          currentItem?.packageUnit,
                          baseUnit
                        )
                      : null;

                  return (
                    <tr
                      key={idx}
                      onFocusCapture={() => setActiveRowIndex(idx)}
                      onClick={() => setActiveRowIndex(idx)}
                      className={`transition-colors ${
                        isActiveRow ? "bg-primary/5" : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="p-2.5 text-center font-mono text-muted-foreground align-top">
                        <div className="h-[42px] flex items-center justify-center">{idx + 1}</div>
                      </td>

                      {/* Nama Barang */}
                      <td className="p-2.5 align-top">
                        <div
                          ref={(el) => {
                            itemSelectContainerRefs.current[idx] = el;
                          }}
                        >
                          <SearchableSelect
                            options={getRowItemOptions(row)}
                            value={row.itemId}
                            onChange={(val) => updateRow(idx, "itemId", val)}
                            autoFocus={pendingFocusRow === idx}
                            onSelectComplete={() => handleSelectItemComplete(idx)}
                            disabled={!supplierId && !showAllItems && !row.itemId}
                            placeholder={
                              !supplierId
                                ? "Select supplier first..."
                                : supplierItems.length > 0 || showAllItems
                                ? "Select item name..."
                                : "No items for this supplier yet"
                            }
                            searchPlaceholder="Type code or name..."
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {currentItem?.code && (
                            <span className="text-[10px] text-muted-foreground font-mono">
                              Code: {currentItem.code}
                            </span>
                          )}
                          {row.prDetailId && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                              From PR
                            </span>
                          )}
                          {row.customItemName && isPendingNewItemId(row.itemId) && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              New Item (auto-added to Master)
                            </span>
                          )}
                        </div>
                        {row.customItemName && isPendingNewItemId(row.itemId) && (
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <span className="text-[10px] font-semibold text-muted-foreground whitespace-nowrap">
                              Part No / Code:
                            </span>
                            <input
                              type="text"
                              value={row.partNo || ""}
                              onChange={(e) => updateRow(idx, "partNo", e.target.value)}
                              placeholder="Optional (blank = auto)"
                              className="h-7 flex-1 min-w-0 rounded-lg border border-input bg-background px-2 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                          </div>
                        )}
                      </td>

                      {/* Deskripsi */}
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            descriptionRefs.current[idx] = el;
                          }}
                          type="text"
                          className={cellInputClass}
                          placeholder="Description / size / type..."
                          value={row.description || ""}
                          onChange={(e) => updateRow(idx, "description", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              focusElement(qtyRefs.current[idx]);
                            }
                          }}
                        />
                      </td>

                      {/* Qty */}
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            qtyRefs.current[idx] = el;
                          }}
                          name={`qty_${idx}`}
                          type="number"
                          min={simplePkgCheck?.hasPackaging ? simplePkgCheck.size : 1}
                          step={simplePkgCheck?.hasPackaging ? simplePkgCheck.size : 1}
                          className={`${cellInputClass} text-right font-bold ${
                            simplePkgCheck && !simplePkgCheck.isValid
                              ? "border-rose-500 text-rose-600 dark:text-rose-400"
                              : !row.qty
                              ? "border-amber-500/60"
                              : ""
                          }`}
                          placeholder="Qty"
                          value={row.qty}
                          onChange={(e) => updateRow(idx, "qty", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              simplePkgCheck?.hasPackaging &&
                              (e.key === "ArrowUp" || e.key === "ArrowDown")
                            ) {
                              e.preventDefault();
                              updateRow(
                                idx,
                                "qty",
                                stepPackagingQty(
                                  Number(row.qty) || 0,
                                  simplePkgCheck.size,
                                  e.key === "ArrowUp" ? "up" : "down"
                                )
                              );
                              return;
                            }
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              if (simplePkgCheck && !simplePkgCheck.isValid) return;
                              focusElement(unitRefs.current[idx]);
                            }
                          }}
                          required
                        />
                        {simplePkgCheck?.hasPackaging && simplePkgCheck.isValid && (
                          <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium text-right">
                            = {simplePkgCheck.packs} {simplePkgCheck.pkgUnit}
                          </p>
                        )}
                        {simplePkgCheck?.hasPackaging && !simplePkgCheck.isValid && (
                          <div className="mt-1 space-y-1 text-right">
                            <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Multiples of {simplePkgCheck.size} {simplePkgCheck.baseUnit}
                            </p>
                            <div className="flex flex-wrap justify-end gap-1">
                              {simplePkgCheck.recommendations.map((rec) => (
                                <button
                                  key={rec.qty}
                                  type="button"
                                  onClick={() => updateRow(idx, "qty", rec.qty)}
                                  className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                                >
                                  {rec.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Satuan */}
                      <td className="p-2.5 align-top">
                        <input
                          ref={(el) => {
                            unitRefs.current[idx] = el;
                          }}
                          type="text"
                          className={`${cellInputClass} text-center font-semibold uppercase`}
                          placeholder="pcs"
                          value={row.unit ?? baseUnit}
                          onChange={(e) => updateRow(idx, "unit", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              focusElement(unitPriceRefs.current[idx]);
                            }
                          }}
                        />
                      </td>

                      {/* Harga Satuan */}
                      <td className="p-2.5 align-top">
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold">
                            {currencySymbol}
                          </span>
                          <input
                            ref={(el) => {
                              unitPriceRefs.current[idx] = el;
                            }}
                            name={`unitPrice_${idx}`}
                            type="text"
                            inputMode="decimal"
                            className={`${cellInputClass} text-right font-bold pl-9 ${
                              isPriceDifferent
                                ? "border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                : ""
                            }`}
                            placeholder="0"
                            value={formatAccountingInputValue(row.unitPrice)}
                            onChange={(e) =>
                              updateRow(idx, "unitPrice", parseAccountingInput(e.target.value))
                            }
                            onKeyDown={(e) => {
                              if (
                                e.key === "Enter" &&
                                !e.shiftKey &&
                                !e.altKey &&
                                !e.ctrlKey &&
                                !e.metaKey
                              ) {
                                e.preventDefault();
                                if (idx === rows.length - 1) {
                                  addRow(true);
                                } else {
                                  focusItemRow(idx + 1);
                                }
                              }
                            }}
                          />
                        </div>
                        {isPriceDifferent ? (
                          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block text-right mt-1 whitespace-nowrap">
                            Master: {masterPrice > 0 ? formatAccountingNumber(masterPrice, 2) : "empty"}
                          </span>
                        ) : masterPrice > 0 ? (
                          <span className="text-[10px] text-muted-foreground block text-right mt-1">
                            Master price
                          </span>
                        ) : null}
                      </td>

                      {/* Subtotal */}
                      <td className="p-2.5 text-right align-top font-bold text-foreground whitespace-nowrap">
                        <div className="h-[42px] flex items-center justify-end text-sm">
                          {currencySymbol} {formatAccountingNumber(rowAmount, 2)}
                        </div>
                      </td>

                      {/* Aksi */}
                      <td className="p-2.5 text-center align-top">
                        <div className="h-[42px] flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => requestDeleteRow(idx)}
                            disabled={rows.length === 1 && !isRowFilled(row)}
                            className="p-2 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition disabled:opacity-25 cursor-pointer"
                            title="Delete row (Alt+Backspace)"
                          >
                            <Trash2 className="w-4 h-4 mx-auto" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                const standardPkgCheck =
                  !hasPackaging && pkgSize && pkgSize > 1
                    ? validatePackagingQty(
                        Number(row.qty) || 0,
                        pkgSize,
                        currentItem?.packageUnit,
                        baseUnit
                      )
                    : null;

                return (
                  <tr
                    key={idx}
                    onFocusCapture={() => setActiveRowIndex(idx)}
                    onClick={() => setActiveRowIndex(idx)}
                    className={`transition-colors ${
                      isActiveRow ? "bg-primary/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <td className="p-2.5 text-center font-mono text-muted-foreground align-top pt-3.5">
                      {idx + 1}
                    </td>

                    {/* Barang (Kode & Nama) */}
                    <td className="p-2.5 align-top">
                      <div
                        ref={(el) => {
                          itemSelectContainerRefs.current[idx] = el;
                        }}
                      >
                        <SearchableSelect
                          options={getRowItemOptions(row)}
                          value={row.itemId}
                          onChange={(val) => updateRow(idx, "itemId", val)}
                          autoFocus={pendingFocusRow === idx}
                          onSelectComplete={() => handleSelectItemComplete(idx)}
                          disabled={!supplierId && !showAllItems && !row.itemId}
                          placeholder={
                            !supplierId
                              ? "Select supplier first..."
                              : supplierItems.length > 0 || showAllItems
                              ? "Select item..."
                              : "No items for this supplier yet"
                          }
                          searchPlaceholder="Type code or name..."
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {currentItem?.code && (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            Code: {currentItem.code}
                          </span>
                        )}
                        {row.prDetailId && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                            From PR
                          </span>
                        )}
                        {row.customItemName && isPendingNewItemId(row.itemId) && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            New Item (auto-added to Master)
                          </span>
                        )}
                      </div>
                      {row.customItemName && isPendingNewItemId(row.itemId) && (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-muted-foreground whitespace-nowrap">
                            Part No / Code:
                          </span>
                          <input
                            type="text"
                            value={row.partNo || ""}
                            onChange={(e) => updateRow(idx, "partNo", e.target.value)}
                            placeholder="Optional (blank = auto)"
                            className="h-7 flex-1 min-w-0 rounded-lg border border-input bg-background px-2 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                          />
                        </div>
                      )}
                    </td>

                    {/* Kemasan */}
                    <td className="p-2.5 align-top">
                      {hasPackaging ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={(el) => {
                                packageQtyRefs.current[idx] = el;
                              }}
                              type="number"
                              min={1}
                              step={1}
                              className={`${cellInputClass} text-right font-bold w-24 ${
                                !row.packageQty ? "border-amber-500/60" : ""
                              }`}
                              placeholder="0"
                              value={row.packageQty}
                              onChange={(e) => updateRow(idx, "packageQty", e.target.value)}
                              onKeyDown={(e) => {
                                if (
                                  e.key === "Enter" &&
                                  !e.shiftKey &&
                                  !e.altKey &&
                                  !e.ctrlKey &&
                                  !e.metaKey
                                ) {
                                  e.preventDefault();
                                  focusElement(unitPriceRefs.current[idx]);
                                }
                              }}
                            />
                            <span className="text-[11px] font-semibold text-foreground uppercase shrink-0">
                              {pkgUnit}
                            </span>
                          </div>
                          <p className="text-[10px] text-muted-foreground font-mono">
                            1 {pkgUnit} = {pkgSize} {baseUnit}
                          </p>
                        </div>
                      ) : (
                        <div className="h-[42px] flex items-center justify-center text-muted-foreground">-</div>
                      )}
                    </td>

                    {/* Qty (Satuan Dasar) */}
                    <td className="p-2.5 align-top">
                      <div className="relative">
                        <input
                          ref={(el) => {
                            qtyRefs.current[idx] = el;
                          }}
                          name={`qty_${idx}`}
                          type="number"
                          min={standardPkgCheck?.hasPackaging ? standardPkgCheck.size : 1}
                          step={standardPkgCheck?.hasPackaging ? standardPkgCheck.size : 1}
                          readOnly={hasPackaging}
                          className={`${cellInputClass} text-right font-bold ${
                            hasPackaging
                              ? "bg-muted text-muted-foreground cursor-not-allowed select-none"
                              : standardPkgCheck && !standardPkgCheck.isValid
                              ? "border-rose-500 text-rose-600 dark:text-rose-400"
                              : !row.qty
                              ? "border-amber-500/60"
                              : ""
                          }`}
                          placeholder={hasPackaging ? "Auto" : "Qty"}
                          value={row.qty}
                          onChange={(e) => updateRow(idx, "qty", e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              standardPkgCheck?.hasPackaging &&
                              (e.key === "ArrowUp" || e.key === "ArrowDown")
                            ) {
                              e.preventDefault();
                              updateRow(
                                idx,
                                "qty",
                                stepPackagingQty(
                                  Number(row.qty) || 0,
                                  standardPkgCheck.size,
                                  e.key === "ArrowUp" ? "up" : "down"
                                )
                              );
                              return;
                            }
                            if (
                              !hasPackaging &&
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              if (standardPkgCheck && !standardPkgCheck.isValid) return;
                              focusElement(unitPriceRefs.current[idx]);
                            }
                          }}
                          required
                        />
                      </div>
                      {hasPackaging ? (
                        <div
                          className="flex items-center justify-end gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1"
                          title={`Locked: ${row.packageQty || 0} x ${pkgSize} ${baseUnit}`}
                        >
                          <Lock className="w-2.5 h-2.5 shrink-0" />
                          <span>
                            {row.packageQty || 0} x {pkgSize}
                          </span>
                        </div>
                      ) : standardPkgCheck?.hasPackaging && !standardPkgCheck.isValid ? (
                        <div className="mt-1 space-y-1 text-right">
                          <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            Multiples of {standardPkgCheck.size} {standardPkgCheck.baseUnit}
                          </p>
                          <div className="flex flex-wrap justify-end gap-1">
                            {standardPkgCheck.recommendations.map((rec) => (
                              <button
                                key={rec.qty}
                                type="button"
                                onClick={() => updateRow(idx, "qty", rec.qty)}
                                className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                              >
                                {rec.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </td>

                    {/* Satuan Dasar */}
                    <td className="p-2.5 text-center align-top font-semibold uppercase text-xs text-muted-foreground">
                      <div className="h-[42px] flex items-center justify-center">{baseUnit}</div>
                    </td>

                    {/* Harga Satuan */}
                    <td className="p-2.5 align-top">
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-semibold">
                          {currencySymbol}
                        </span>
                        <input
                          ref={(el) => {
                            unitPriceRefs.current[idx] = el;
                          }}
                          name={`unitPrice_${idx}`}
                          type="text"
                          inputMode="decimal"
                          className={`${cellInputClass} text-right font-bold pl-9 ${
                            isPriceDifferent
                              ? "border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                              : ""
                          }`}
                          placeholder="0"
                          value={formatAccountingInputValue(row.unitPrice)}
                          onChange={(e) =>
                            updateRow(idx, "unitPrice", parseAccountingInput(e.target.value))
                          }
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.altKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              e.preventDefault();
                              if (idx === rows.length - 1) {
                                addRow(true);
                              } else {
                                focusItemRow(idx + 1);
                              }
                            }
                          }}
                        />
                      </div>
                      {isPriceDifferent ? (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block text-right mt-1 whitespace-nowrap">
                          Master: {masterPrice > 0 ? masterPrice.toLocaleString("id-ID") : "empty"}
                        </span>
                      ) : masterPrice > 0 ? (
                        <span className="text-[10px] text-muted-foreground block text-right mt-1">
                          Master price
                        </span>
                      ) : null}
                    </td>

                    {/* Subtotal */}
                    <td className="p-2.5 text-right align-top font-bold text-foreground whitespace-nowrap">
                      <div className="h-[42px] flex items-center justify-end text-sm">
                        {currencySymbol} {formatAccountingNumber(rowAmount, 2)}
                      </div>
                    </td>

                    {/* Aksi */}
                    <td className="p-2.5 text-center align-top">
                      <div className="h-[42px] flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => requestDeleteRow(idx)}
                          disabled={rows.length === 1 && !isRowFilled(row)}
                          className="p-2 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition disabled:opacity-25 cursor-pointer"
                          title="Delete row (Alt+Backspace)"
                        >
                          <Trash2 className="w-4 h-4 mx-auto" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Summary Footer inside Card 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-border">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="bg-muted/40 border border-border rounded-xl p-3.5 text-xs flex flex-col sm:flex-row sm:items-center gap-1.5">
              <span className="font-bold uppercase tracking-wider text-muted-foreground shrink-0">
                Amount in Words:
              </span>
              <span className="font-semibold italic text-foreground capitalize">
                # {terbilangText} #
              </span>
            </div>

            {priceChangedCount > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  There {priceChangedCount === 1 ? "is" : "are"} <strong>{priceChangedCount} {priceChangedCount === 1 ? "item" : "items"}</strong> with updated unit prices. Saving this PO will automatically update Master Items and record the price history.
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="bg-muted/40 border border-border rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Sub Total</span>
                <span className="font-semibold text-foreground">{formatMoney(subtotal)}</span>
              </div>

              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-muted-foreground font-medium">
                  <input
                    type="checkbox"
                    checked={includeVat}
                    onChange={(e) => setIncludeVat(e.target.checked)}
                    className="rounded border-input text-primary focus:ring-0"
                  />
                  <span>VAT (11%)</span>
                </label>
                <span className="font-semibold text-foreground">{formatMoney(vatAmount)}</span>
              </div>

              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">Grand Total</span>
                <span className="text-base font-bold text-foreground">{formatMoney(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── CARD 3: QUOTATION PEMBANDING (OPSIONAL, INTERNAL PURCHASING/APPROVER) ─── */}
      <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
              <Paperclip className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Comparative Quotations <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
              </h2>
              <p className="text-xs text-muted-foreground">
                Attach PDF / image quotes from multiple vendors for Manager &amp; Presdir review (not visible to Suppliers).
              </p>
            </div>
          </div>
          {queuedQuotations.length > 0 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold shrink-0">
              {queuedQuotations.length} {queuedQuotations.length === 1 ? "attachment" : "attachments"} ready to save
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                Vendor / Supplier Name *
              </label>
              {selectedSupplier && (
                <button
                  type="button"
                  onClick={() => setDraftQuoteVendor(selectedSupplier.name)}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Use PO Supplier
                </button>
              )}
            </div>
            <input
              type="text"
              value={draftQuoteVendor}
              onChange={(e) => setDraftQuoteVendor(e.target.value)}
              placeholder="e.g. PT Shinanoa / Comparative Vendor B"
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">Quotation No.</label>
            <input
              type="text"
              value={draftQuoteNumber}
              onChange={(e) => setDraftQuoteNumber(e.target.value)}
              placeholder="QT-2026-001"
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Total Price ({currencySymbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={formatAccountingInputValue(draftQuoteAmount)}
              onChange={(e) =>
                setDraftQuoteAmount(
                  e.target.value.trim() === "" ? "" : String(parseAccountingInput(e.target.value))
                )
              }
              placeholder="Optional, e.g. 1.500.000"
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring tabular-nums"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Quotation File (PDF / Image) *
            </label>
            <input
              ref={quoteFileInputRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                setQuoteError(null);
                setDraftQuoteFile(e.target.files?.[0] ?? null);
              }}
              className="w-full h-10 rounded-xl border border-input bg-background px-2.5 py-2 text-xs text-foreground file:mr-2.5 file:rounded-lg file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-foreground cursor-pointer"
            />
          </div>

          <div className="md:col-span-6 space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={draftQuoteNotes}
              onChange={(e) => setDraftQuoteNotes(e.target.value)}
              placeholder="e.g. 3-day lead time, lowest price / 1-year warranty"
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="md:col-span-3 flex items-center h-10">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draftQuoteSelected}
                onChange={(e) => setDraftQuoteSelected(e.target.checked)}
                className="rounded border-input text-primary focus:ring-0"
              />
              <span>Mark as Selected Vendor</span>
            </label>
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setQuoteError(null);
                if (!draftQuoteVendor.trim()) {
                  setQuoteError("Vendor name is required.");
                  return;
                }
                if (!draftQuoteFile) {
                  setQuoteError("Please select a PDF or image quotation file first.");
                  return;
                }
                if (draftQuoteFile.size > 10 * 1024 * 1024) {
                  setQuoteError("Maximum file size is 10 MB.");
                  return;
                }
                const newEntry: QueuedQuotation = {
                  tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  file: draftQuoteFile,
                  vendorName: draftQuoteVendor.trim(),
                  quotationNumber: draftQuoteNumber.trim(),
                  totalAmount: draftQuoteAmount,
                  isSelected: draftQuoteSelected,
                  notes: draftQuoteNotes.trim(),
                };
                setQueuedQuotations((prev) => [
                  ...(draftQuoteSelected
                    ? prev.map((item) => ({ ...item, isSelected: false }))
                    : prev),
                  newEntry,
                ]);
                setDraftQuoteFile(null);
                setDraftQuoteVendor("");
                setDraftQuoteNumber("");
                setDraftQuoteAmount("");
                setDraftQuoteSelected(false);
                setDraftQuoteNotes("");
                if (quoteFileInputRef.current) {
                  quoteFileInputRef.current.value = "";
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 text-xs font-semibold text-primary transition cursor-pointer w-full md:w-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Attachment</span>
            </button>
          </div>
        </div>

        {quoteError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{quoteError}</span>
          </div>
        )}

        {queuedQuotations.length > 0 && (
          <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
            {queuedQuotations.map((q) => (
              <div
                key={q.tempId}
                className="p-3 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-foreground">{q.vendorName}</span>
                      {q.isSelected ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          <Star className="w-3 h-3 fill-current" />
                          Selected Vendor
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-border bg-muted text-muted-foreground text-[10px] font-medium">
                          Comparator
                        </span>
                      )}
                      {q.quotationNumber && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          No: {q.quotationNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {q.file.name} ({Math.max(1, Math.round(q.file.size / 1024))} KB)
                      {q.notes ? ` · ${q.notes}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  {q.totalAmount !== "" && (
                    <span className="font-bold text-foreground tabular-nums">
                      {formatMoney(Number(q.totalAmount) || 0)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setQueuedQuotations((prev) => prev.filter((item) => item.tempId !== q.tempId))
                    }
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── ACTION FOOTER ─── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border">
        <Link
          href="/purchasing/purchase-orders"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition w-full sm:w-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Cancel / Back to PO List</span>
        </Link>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer w-full sm:w-auto"
        >
          <Send className="w-3.5 h-3.5" />
          <span>
            {submitting ? "Saving PO & Updating Master..." : "Save Purchase Order (PO)"}
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded border border-white/25 bg-white/15 px-1.5 py-0.5 text-[10px] font-medium">
            Ctrl+Enter
          </kbd>
        </button>
      </div>

      {/* ─── MODAL: PILIH PURCHASE REQUEST ─── */}
      {showPrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl max-w-3xl w-full shadow-2xl border border-border overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    Pull Data from Purchase Request (PR)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Select an approved PR, then check the items you want to include in this PO.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPrModal(false)}
                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {loadingPrs ? (
                <div className="text-center py-12 text-muted-foreground text-xs">
                  Loading Purchase Requests ready for PO...
                </div>
              ) : availablePrs.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <AlertCircle className="w-9 h-9 text-amber-500 mx-auto" />
                  <div className="font-bold text-sm text-foreground">
                    No PRs Awaiting PO Creation
                  </div>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    All Purchase Requests have already been converted to POs or are awaiting approval from the Department Supervisor/Manager.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-foreground">
                      Select Purchase Request Document:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-0.5">
                      {availablePrs.map((p) => {
                        const isSelected = selectedPrForImport?.id === p.id;
                        const pendingCount = (p.details || []).filter(
                          (d: any) =>
                            d.status === "PENDING" && !(d.poDetails && d.poDetails.length > 0)
                        ).length;

                        return (
                          <div
                            key={p.id}
                            onClick={() => handleSelectPrInModal(p)}
                            className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? "border-indigo-500 bg-indigo-500/10 shadow-xs ring-1 ring-indigo-500"
                                : "border-border bg-card hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-xs text-foreground">
                                {p.prNumber}
                              </span>
                              {p.urgency === "URGENT" && (
                                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/30">
                                  URGENT
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-foreground mt-1">
                              {p.department}
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center justify-between mt-1">
                              <span>Requester: {p.requestedBy?.name || "Admin"}</span>
                              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {pendingCount} remaining
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {selectedPrForImport && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-foreground">
                          Available Items in {selectedPrForImport.prNumber}:
                        </div>
                        <button
                          type="button"
                          onClick={toggleSelectAllPrDetailsInModal}
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                        >
                          Select All / Deselect All
                        </button>
                      </div>

                      <div className="border border-border rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                            <tr>
                              <th className="p-2.5 w-10 text-center">#</th>
                              <th className="p-2.5">Item Name</th>
                              <th className="p-2.5 text-center w-20">Qty</th>
                              <th className="p-2.5 w-16">Unit</th>
                              <th className="p-2.5 text-right w-28">Est. Price</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border bg-card">
                            {(selectedPrForImport.details || [])
                              .filter(
                                (d: any) =>
                                  d.status === "PENDING" &&
                                  !(d.poDetails && d.poDetails.length > 0)
                              )
                              .map((d: any) => {
                                const isChecked = selectedPrDetailChecklist.includes(d.id);
                                return (
                                  <tr
                                    key={d.id}
                                    onClick={() => togglePrDetailItemInModal(d.id)}
                                    className={`cursor-pointer transition-colors ${
                                      isChecked ? "bg-indigo-500/10" : "hover:bg-muted/30"
                                    }`}
                                  >
                                    <td className="p-2.5 text-center">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => togglePrDetailItemInModal(d.id)}
                                        className="rounded border-input text-indigo-600 focus:ring-0 cursor-pointer"
                                      />
                                    </td>
                                    <td className="p-2.5">
                                      <div className="font-semibold text-foreground">
                                        {d.item ? `${d.item.code} - ${d.item.name}` : d.customItemName}
                                      </div>
                                      {d.specifications && (
                                        <div className="text-[10px] text-muted-foreground mt-0.5">
                                          Spec: {d.specifications}
                                        </div>
                                      )}
                                    </td>
                                    <td className="p-2.5 text-center font-bold text-foreground">
                                      {d.qty}
                                    </td>
                                    <td className="p-2.5 text-muted-foreground">
                                      {d.unit || d.item?.unit || "Pcs"}
                                    </td>
                                    <td className="p-2.5 text-right font-mono text-muted-foreground">
                                      {d.estimatedPrice
                                        ? `Rp ${Number(d.estimatedPrice).toLocaleString("id-ID")}`
                                        : "-"}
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
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-border flex items-center justify-between bg-muted/40">
              <button
                type="button"
                onClick={() => setShowPrModal(false)}
                className="px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedPrForImport || selectedPrDetailChecklist.length === 0}
                onClick={handleConfirmImportPr}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Pull {selectedPrDetailChecklist.length} Item{selectedPrDetailChecklist.length === 1 ? "" : "s"} to PO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── DIALOG KONFIRMASI BARANG DUPLIKAT ─── */}
      <AlertDialog
        open={duplicatePrompt !== null}
        onOpenChange={(open) => {
          if (!open) cancelDuplicatePrompt();
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Item Already in Row #
              {duplicatePrompt !== null ? duplicatePrompt.existingIndex + 1 : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {duplicatePrompt
                ? `Item "${duplicatePrompt.itemLabel}" is already selected with qty ${duplicatePrompt.existingQtyDisplay}. Would you like to add (${duplicatePrompt.incrementDisplay}) to that row?`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={cancelDuplicatePrompt}>Cancel (Esc)</AlertDialogCancel>
            <AlertDialogAction onClick={confirmMergeDuplicate}>
              Yes, Add Qty (Enter)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── DIALOG KONFIRMASI HAPUS BARIS TERISI ─── */}
      <AlertDialog
        open={pendingDeleteRow !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteRow(null);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete Row #{pendingDeleteRow !== null ? pendingDeleteRow + 1 : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {(() => {
                if (pendingDeleteRow === null) return null;
                const target = rows[pendingDeleteRow];
                if (!target) return null;
                const matched = target.itemId
                  ? items.find((m) => m.id === target.itemId)
                  : null;
                const label = matched
                  ? `${matched.code} - ${matched.name}`
                  : target.customItemName || target.prItemLabel || target.partNo || "Item row";
                return `Row "${label}" contains item data. Press Enter to delete or Esc to cancel.`;
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel (Esc)</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  if (pendingDeleteRow !== null) {
                    removeRowAndFocus(pendingDeleteRow);
                  }
                }}
              >
                Delete Row (Enter)
              </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── DIALOG PILIH GUDANG TUJUAN SAAT MULTI-DEPARTEMEN ─── */}
      <AlertDialog
        open={showMultiDeptWarehouseDialog}
        onOpenChange={setShowMultiDeptWarehouseDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Select Destination Warehouse</AlertDialogTitle>
            <AlertDialogDescription>
              You selected multiple departments ({selectedDepts.join(", ")}). Please choose the destination warehouse for this PO:
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2 py-1">
            {warehouses.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setWarehouseId(w.id);
                  setShowMultiDeptWarehouseDialog(false);
                }}
                className="w-full bg-background hover:bg-muted border border-border rounded-xl px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition cursor-pointer"
              >
                <span className="text-xs font-semibold text-foreground">{w.name}</span>
                {w.code && (
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                    {w.code}
                  </span>
                )}
              </button>
            ))}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel>Select Later</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
