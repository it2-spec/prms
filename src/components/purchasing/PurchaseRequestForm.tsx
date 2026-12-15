"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageTitle, Card, Button } from "@/components/ui";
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
import SearchableSelect from "@/components/SearchableSelect";
import { validatePackagingQty, stepPackagingQty } from "@/lib/packaging";
import {
  ArrowLeft,
  Plus,
  Trash2,
  AlertTriangle,
  Send,
  FileText,
  Save,
  Sparkles,
  RefreshCw,
} from "lucide-react";

type ItemOption = {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  packageUnit: string | null;
  packageSize?: number | null;
  lastUnitPrice: number | null;
};

type PRFormItem = {
  isCustom: boolean;
  itemId: string;
  customItemName: string;
  specifications: string;
  qty: number;
  unit: string;
  estimatedPrice: number;
  notes: string;
};

interface PurchaseRequestFormProps {
  mode: "create" | "edit";
  prId?: string;
}

const DEFAULT_PRODUCTION_DEPTS = ["Molding", "Plating", "Painting 1", "Painting 2"];
const DEFAULT_INDIRECT_DEPTS = [
  "PP,QC,QA",
  "Assembly",
  "PPIC & Logistics",
  "Maintenance",
  "HR GA",
];
const ALL_DEPTS = [
  "Molding",
  "Plating",
  "Painting 1",
  "Painting 2",
  "PP,QC,QA",
  "Assembly",
  "PPIC & Logistics",
  "Maintenance",
  "HR GA",
];

function createEmptyItem(): PRFormItem {
  return {
    isCustom: false,
    itemId: "",
    customItemName: "",
    specifications: "",
    qty: 1,
    unit: "Pcs",
    estimatedPrice: 0,
    notes: "",
  };
}

export default function PurchaseRequestForm({ mode, prId }: PurchaseRequestFormProps) {
  const router = useRouter();
  const isEdit = mode === "edit";

  const [masterItems, setMasterItems] = useState<ItemOption[]>([]);
  const [hydratedItemOptions, setHydratedItemOptions] = useState<ItemOption[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [loadingPr, setLoadingPr] = useState(isEdit);
  const [editBlockedReason, setEditBlockedReason] = useState<string | null>(null);
  const [prNumber, setPrNumber] = useState<string>("");

  // Form states
  const [department, setDepartment] = useState("");
  const [availableDepts, setAvailableDepts] = useState<string[]>([]);
  const [requiredDate, setRequiredDate] = useState("");
  const [urgency, setUrgency] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [purposeNotes, setPurposeNotes] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");

  const [items, setItems] = useState<PRFormItem[]>([createEmptyItem()]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingFocusRow, setPendingFocusRow] = useState<number | null>(null);
  const [deleteConfirmRow, setDeleteConfirmRow] = useState<number | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    sourceIndex: number;
    existingIndex: number;
    itemId: string;
    itemLabel: string;
    existingQtyDisplay: string;
    incrementDisplay: string;
    step: number;
  } | null>(null);
  const duplicateDetectedRef = useRef(false);
  const shouldFocusNewRowRef = useRef(false);
  const activeRowRef = useRef<number | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const qtyRefs = useRef<(HTMLInputElement | null)[]>([]);
  const unitRefs = useRef<(HTMLInputElement | null)[]>([]);
  const notesRefs = useRef<(HTMLInputElement | null)[]>([]);
  const handleSubmitRef = useRef<(action: "DRAFT" | "SUBMIT") => void>(() => {});

  function focusInput(el: HTMLInputElement | null) {
    if (!el) return;
    el.focus();
    el.select();
  }

  // Load user profile, available departments, and PR data (when editing)
  useEffect(() => {
    let isCancelled = false;

    async function initForm() {
      try {
        const [userRes, prRes] = await Promise.all([
          fetch("/api/user/profile").catch(() => null),
          isEdit && prId ? fetch(`/api/purchase-requests/${prId}`).catch(() => null) : Promise.resolve(null),
        ]);

        let currentUser: any = null;
        let userDepts: string[] = [];

        if (userRes && userRes.ok) {
          currentUser = await userRes.json();
          if (currentUser.role === "ADMIN_PRODUKSI") {
            userDepts = currentUser.departments?.length
              ? currentUser.departments
              : DEFAULT_PRODUCTION_DEPTS;
          } else if (currentUser.role === "ADMIN_INDIRECT") {
            userDepts = currentUser.departments?.length
              ? currentUser.departments
              : DEFAULT_INDIRECT_DEPTS;
          } else {
            userDepts = currentUser.departments?.length ? currentUser.departments : ALL_DEPTS;
          }
        } else {
          userDepts = ALL_DEPTS;
        }

        if (isEdit && prId) {
          if (!prRes || !prRes.ok) {
            if (!isCancelled) {
              setEditBlockedReason("Purchase Request not found.");
              setLoadingPr(false);
            }
            return;
          }

          const pr = await prRes.json();
          if (isCancelled) return;

          setPrNumber(pr.prNumber || "");

          if (!["DRAFT", "PENDING_APPROVAL"].includes(pr.status)) {
            setEditBlockedReason(
              `PR ${pr.prNumber || ""} has status ${pr.status} and can no longer be edited.`
            );
            setLoadingPr(false);
            return;
          }

          if (
            currentUser &&
            currentUser.role !== "PURCHASING" &&
            pr.requestedBy?.id &&
            pr.requestedBy.id !== currentUser.id
          ) {
            setEditBlockedReason("Only the requester or Purchasing can edit this PR.");
            setLoadingPr(false);
            return;
          }

          const mergedDepts = userDepts.includes(pr.department)
            ? userDepts
            : [pr.department, ...userDepts];

          setAvailableDepts(mergedDepts);
          setDepartment(pr.department || "");
          setRequiredDate(
            pr.requiredDate ? new Date(pr.requiredDate).toISOString().slice(0, 10) : ""
          );
          setUrgency(pr.urgency === "URGENT" ? "URGENT" : "NORMAL");
          setPurposeNotes(pr.purposeNotes || "");
          setAttachmentUrl(pr.attachmentUrl || "");

          if (Array.isArray(pr.details) && pr.details.length > 0) {
            const hydratedOpts: ItemOption[] = [];
            for (const d of pr.details) {
              if (d.item && d.item.id && !hydratedOpts.some((x) => x.id === d.item.id)) {
                hydratedOpts.push({
                  id: d.item.id,
                  code: d.item.code || "",
                  name: d.item.name || "",
                  unit: d.item.unit ?? null,
                  packageUnit: d.item.packageUnit ?? null,
                  packageSize: d.item.packageSize != null ? Number(d.item.packageSize) : null,
                  lastUnitPrice: null,
                });
              }
            }
            setHydratedItemOptions(hydratedOpts);
            setItems(
              pr.details.map((d: any) => ({
                isCustom: !d.itemId,
                itemId: d.itemId || "",
                customItemName: d.itemId ? "" : d.customItemName || "",
                specifications: d.specifications || "",
                qty: Number(d.qty) || 1,
                unit: d.unit || d.item?.unit || d.item?.packageUnit || "Pcs",
                estimatedPrice: 0,
                notes: d.notes || "",
              }))
            );
          } else {
            setHydratedItemOptions([]);
            setItems([createEmptyItem()]);
          }
          setLoadingPr(false);
        } else {
          if (isCancelled) return;
          setAvailableDepts(userDepts);
          if (userDepts.length > 0) {
            setDepartment(userDepts[0]);
          }
        }
      } catch (e) {
        console.error("Error initializing PR form:", e);
        if (!isCancelled && isEdit) {
          setEditBlockedReason("Failed to load Purchase Request data.");
          setLoadingPr(false);
        }
      }
    }

    initForm();
    return () => {
      isCancelled = true;
    };
  }, [isEdit, prId]);

  // Load master items strictly filtered by selected department
  useEffect(() => {
    if (!department) {
      setMasterItems([]);
      setLoadingItems(false);
      return;
    }

    let isCancelled = false;
    setLoadingItems(true);

    fetch(
      `/api/master/items?department=${encodeURIComponent(department)}&strictDepartment=true`
    )
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!isCancelled && Array.isArray(data)) {
          setMasterItems(data);
        }
      })
      .catch((err) => console.error("Error fetching items for department:", err))
      .finally(() => {
        if (!isCancelled) setLoadingItems(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [department]);

  const handleAddItem = useCallback(() => {
    shouldFocusNewRowRef.current = true;
    setItems((prev) => [...prev, createEmptyItem()]);
  }, []);

  useEffect(() => {
    if (shouldFocusNewRowRef.current) {
      shouldFocusNewRowRef.current = false;
      setPendingFocusRow(items.length - 1);
    }
  }, [items.length]);

  useEffect(() => {
    if (pendingFocusRow === null) return;
    const timer = setTimeout(() => setPendingFocusRow(null), 50);
    return () => clearTimeout(timer);
  }, [pendingFocusRow]);

  const removeRowAndFocus = useCallback((index: number) => {
    if (itemsRef.current.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
    setDeleteConfirmRow(null);
    const nextFocusIdx = Math.max(0, index - 1);
    activeRowRef.current = nextFocusIdx;
    setPendingFocusRow(nextFocusIdx);
  }, []);

  const requestDeleteRow = useCallback(
    (index: number) => {
      if (itemsRef.current.length <= 1) return;
      const row = itemsRef.current[index];
      if (!row) return;
      const isFilled = Boolean(row.itemId || row.customItemName.trim());
      if (isFilled) {
        setDeleteConfirmRow(index);
      } else {
        removeRowAndFocus(index);
      }
    },
    [removeRowAndFocus]
  );

  const confirmMergeDuplicate = useCallback(() => {
    if (!duplicatePrompt) return;
    const { sourceIndex, existingIndex, step } = duplicatePrompt;
    const currentItems = itemsRef.current;
    const willRemoveSource = currentItems.length > 1;
    const targetFocusIndex =
      willRemoveSource && sourceIndex < existingIndex ? existingIndex - 1 : existingIndex;

    setItems((prev) => {
      const updated = prev.map((it, idx) =>
        idx === existingIndex ? { ...it, qty: (Number(it.qty) || 0) + step } : it
      );
      if (updated.length <= 1) return updated;
      return updated.filter((_, idx) => idx !== sourceIndex);
    });

    setDuplicatePrompt(null);
    activeRowRef.current = targetFocusIndex;
    setTimeout(() => {
      focusInput(qtyRefs.current[targetFocusIndex]);
    }, 30);
  }, [duplicatePrompt]);

  const cancelDuplicatePrompt = useCallback(() => {
    if (!duplicatePrompt) return;
    const { sourceIndex } = duplicatePrompt;
    setDuplicatePrompt(null);
    setTimeout(() => {
      setPendingFocusRow(sourceIndex);
    }, 30);
  }, [duplicatePrompt]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (submitting || loadingPr || editBlockedReason) return;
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
      if (deleteConfirmRow !== null) {
        if (e.key === "Escape") {
          e.preventDefault();
          setDeleteConfirmRow(null);
        } else if (e.key === "Enter") {
          e.preventDefault();
          removeRowAndFocus(deleteConfirmRow);
        }
        return;
      }

      if (e.altKey && e.key === "Enter") {
        e.preventDefault();
        handleAddItem();
      } else if (e.altKey && (e.key === "Backspace" || e.key === "Delete")) {
        e.preventDefault();
        const targetIdx =
          activeRowRef.current !== null && activeRowRef.current < itemsRef.current.length
            ? activeRowRef.current
            : itemsRef.current.length - 1;
        requestDeleteRow(targetIdx);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleSubmitRef.current("SUBMIT");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSubmitRef.current("DRAFT");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelDuplicatePrompt,
    confirmMergeDuplicate,
    deleteConfirmRow,
    duplicatePrompt,
    editBlockedReason,
    handleAddItem,
    loadingPr,
    removeRowAndFocus,
    requestDeleteRow,
    submitting,
  ]);

  function handleRemoveItem(index: number) {
    requestDeleteRow(index);
  }

  const selectableItems = useMemo(() => {
    const masterIds = new Set(masterItems.map((m) => m.id));
    const referencedIds = new Set(
      items.filter((it) => !it.isCustom && it.itemId).map((it) => it.itemId)
    );
    const missingHydrated = hydratedItemOptions.filter(
      (opt) => referencedIds.has(opt.id) && !masterIds.has(opt.id)
    );
    return [...masterItems, ...missingHydrated];
  }, [masterItems, hydratedItemOptions, items]);

  function handleItemChange(index: number, patch: Partial<PRFormItem>) {
    if (!patch.isCustom && patch.itemId && patch.itemId !== "") {
      const existingIndex = itemsRef.current.findIndex(
        (it, i) => i !== index && !it.isCustom && it.itemId === patch.itemId
      );
      if (existingIndex !== -1) {
        duplicateDetectedRef.current = true;
        const found = selectableItems.find((m) => m.id === patch.itemId);
        const pkgSize = found?.packageSize ? Number(found.packageSize) : null;
        const hasPkg = Boolean(pkgSize && pkgSize > 1);
        const step = hasPkg && pkgSize ? pkgSize : 1;
        const unitLabel = found?.unit || found?.packageUnit || "Pcs";
        const pkgUnit = found?.packageUnit || "Pack";
        const existingItem = itemsRef.current[existingIndex];
        const existingQty = Number(existingItem?.qty) || 0;
        const existingQtyDisplay = `${existingQty} ${existingItem?.unit || unitLabel}`;
        const incrementDisplay =
          hasPkg && pkgSize ? `+1 ${pkgUnit} (+${pkgSize} ${unitLabel})` : `+1 ${unitLabel}`;

        setDuplicatePrompt({
          sourceIndex: index,
          existingIndex,
          itemId: patch.itemId,
          itemLabel: found ? `${found.code} - ${found.name}` : patch.itemId,
          existingQtyDisplay,
          incrementDisplay,
          step,
        });
        return;
      }
    }

    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };

      if (patch.itemId && patch.itemId !== "") {
        const found = selectableItems.find((m) => m.id === patch.itemId);
        if (found) {
          next[index].unit = found.unit || found.packageUnit || "Pcs";
          const pkgSize = Number(found.packageSize ?? 0);
          if (Number.isFinite(pkgSize) && pkgSize > 1) {
            next[index].qty = pkgSize;
          }
          next[index].estimatedPrice = 0;
        }
      }

      return next;
    });
  }

  async function handleSubmit(action: "DRAFT" | "SUBMIT") {
    setError(null);

    if (!department) {
      setError("Please select a requesting department");
      return;
    }

    if (items.length === 0) {
      setError("At least 1 item is required");
      return;
    }

    // Abaikan baris paling bawah jika dibiarkan kosong setelah tekan Enter
    const effectiveItems = [...items];
    while (
      effectiveItems.length > 1 &&
      !effectiveItems[effectiveItems.length - 1].isCustom &&
      !effectiveItems[effectiveItems.length - 1].itemId &&
      !effectiveItems[effectiveItems.length - 1].customItemName.trim() &&
      !effectiveItems[effectiveItems.length - 1].notes.trim()
    ) {
      effectiveItems.pop();
    }

    // Validasi baris item
    for (let i = 0; i < effectiveItems.length; i++) {
      const it = effectiveItems[i];
      if (!it.isCustom && !it.itemId) {
        setError(
          `Item row #${i + 1}: Please select an item from master items or create a 'New Item'`
        );
        return;
      }
      if (it.isCustom && (!it.customItemName || it.customItemName.trim() === "")) {
        setError(`Item row #${i + 1}: New item name is required`);
        return;
      }
      if (!it.qty || it.qty <= 0) {
        setError(`Item row #${i + 1}: Qty must be greater than 0`);
        focusInput(qtyRefs.current[i]);
        return;
      }
      if (!it.isCustom && it.itemId) {
        const selectedMaster = selectableItems.find((m) => m.id === it.itemId);
        if (selectedMaster) {
          const pkgCheck = validatePackagingQty(
            it.qty,
            selectedMaster.packageSize,
            selectedMaster.packageUnit,
            it.unit || selectedMaster.unit
          );
          if (!pkgCheck.isValid) {
            setError(
              `Item row #${i + 1} (${selectedMaster.code} - ${selectedMaster.name}): ${pkgCheck.message}`
            );
            focusInput(qtyRefs.current[i]);
            return;
          }
        }
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        department,
        requiredDate: requiredDate || null,
        urgency,
        purposeNotes: purposeNotes.trim() || null,
        attachmentUrl: attachmentUrl.trim() || null,
        action,
        details: effectiveItems.map((it) => ({
          itemId: it.isCustom ? null : it.itemId,
          customItemName: it.isCustom ? it.customItemName.trim() : null,
          specifications: it.specifications.trim() || null,
          qty: it.qty,
          unit: it.unit || "Pcs",
          estimatedPrice: 0,
          notes: it.notes.trim() || null,
        })),
      };

      const url =
        isEdit && prId ? `/api/purchase-requests/${prId}` : "/api/purchase-requests";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEdit ? "Failed to update Purchase Request" : "Failed to create Purchase Request")
        );
        return;
      }

      const targetId = isEdit && prId ? prId : data.pr.id;
      router.push(`/purchasing/purchase-requests/${targetId}`);
    } catch (e: any) {
      setError(e.message || "Connection error occurred");
    } finally {
      setSubmitting(false);
    }
  }

  handleSubmitRef.current = handleSubmit;

  const backHref =
    isEdit && prId
      ? `/purchasing/purchase-requests/${prId}`
      : "/purchasing/purchase-requests";

  if (loadingPr) {
    return (
      <div className="p-12 text-center text-muted-foreground flex flex-col items-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
        <p className="text-xs font-medium">Loading Purchase Request...</p>
      </div>
    );
  }

  if (editBlockedReason) {
    return (
      <div className="w-full space-y-4">
        <div className="p-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
            <span>{editBlockedReason}</span>
          </div>
          <Link href={backHref}>
            <Button variant="secondary" type="button" className="text-xs !py-1.5 !px-3">
              Back
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link href={backHref}>
          <button
            type="button"
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {isEdit
              ? `Edit Purchase Request (${prNumber || "..."})`
              : "Create Purchase Request (PR)"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isEdit
              ? "Update item list, quantities, or notes before converting to a PO"
              : "Submit a purchase request for your department"}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Header Form */}
      <Card bodyClassName="space-y-4 !p-5">
        <div className="border-b border-slate-100 pb-3 mb-2">
          <h2 className="text-sm font-bold text-slate-800">Request Information</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Departemen Pemohon */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Requesting Department <span className="text-rose-500">*</span>
            </label>
            <select
              value={department}
              onChange={(e) => {
                const nextDept = e.target.value;
                setDepartment(nextDept);
                // Reset item master dari departemen sebelumnya agar tidak tertukar
                setItems((prev) =>
                  prev.map((it) => (it.isCustom ? it : { ...it, itemId: "" }))
                );
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
            >
              {availableDepts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Based on the requesting unit/section
            </p>
          </div>

          {/* Target Tanggal Dibutuhkan */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Required Date
            </label>
            <input
              type="date"
              value={requiredDate}
              onChange={(e) => setRequiredDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">When goods need to arrive</p>
          </div>

          {/* Tingkat Urgensi */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Priority Level <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setUrgency("NORMAL")}
                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  urgency === "NORMAL"
                    ? "border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setUrgency("URGENT")}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  urgency === "URGENT"
                    ? "border-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-500/20 shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-rose-50/50"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                URGENT
              </button>
            </div>
          </div>
        </div>

        {/* Keperluan / Notes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Purpose / Request Notes
            </label>
            <textarea
              rows={2}
              value={purposeNotes}
              onChange={(e) => setPurposeNotes(e.target.value)}
              placeholder="e.g. Replacement part for molding line 2 / Trial project needs"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supporting Document / Photo (URL / Link)
            </label>
            <input
              type="text"
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="Link to spec sheet / part photo (Google Drive / URL)"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Optional: Attach a link to damage photos or technical drawings if available
            </p>
          </div>
        </div>
      </Card>

      {/* Rincian Item */}
      <Card bodyClassName="!p-0">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-800">Requested Items</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {loadingItems
                ? `Loading items for ${department} department...`
                : department
                ? masterItems.length > 0
                  ? `Showing ${masterItems.length} items for ${department} department. Type a new item name if not listed.`
                  : `No Master Items are assigned to ${department} department yet. You can still type an item name to request a New Item.`
                : "Select a requesting department first to filter available items."}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={handleAddItem}
            className="gap-1.5 text-xs !py-1.5 !px-3"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item Row</span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Alt+Enter
            </kbd>
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200/80 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12 text-center">#</th>
                <th className="px-4 py-3 min-w-[280px]">Item &amp; Specifications</th>
                <th className="px-4 py-3 min-w-[175px] w-44">Qty</th>
                <th className="px-4 py-3 w-28">Unit</th>
                <th className="px-4 py-3 min-w-[160px]">Notes / Remarks</th>
                <th className="px-4 py-3 w-12 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it, idx) => {
                const selectedMaster =
                  !it.isCustom && it.itemId
                    ? selectableItems.find((m) => m.id === it.itemId) || null
                    : null;
                const pkgCheck = selectedMaster
                  ? validatePackagingQty(
                      it.qty,
                      selectedMaster.packageSize,
                      selectedMaster.packageUnit,
                      it.unit || selectedMaster.unit
                    )
                  : null;

                return (
                <tr
                  key={idx}
                  onFocusCapture={() => {
                    activeRowRef.current = idx;
                  }}
                  className="hover:bg-slate-50/50 transition-colors"
                >
                  <td className="px-4 py-3 text-center text-xs text-slate-400 font-mono">
                    {idx + 1}
                  </td>

                  {/* Barang & Spesifikasi */}
                  <td className="px-4 py-3">
                    <div className="space-y-1.5">
                      <SearchableSelect
                        options={selectableItems.map((m) => ({
                          value: m.id,
                          label: `${m.code} – ${m.name}`,
                        }))}
                        value={it.isCustom ? it.customItemName : it.itemId}
                        creatable={true}
                        creatableText={(q) => `+ Create New Item: "${q}" (Non-Master)`}
                        onCreateNew={(customName) => {
                          handleItemChange(idx, {
                            isCustom: true,
                            itemId: "",
                            customItemName: customName,
                          });
                        }}
                        onChange={(selectedId) => {
                          handleItemChange(idx, {
                            isCustom: false,
                            itemId: selectedId,
                            customItemName: "",
                          });
                        }}
                        autoFocus={pendingFocusRow === idx}
                        onSelectComplete={() => {
                          if (duplicateDetectedRef.current) {
                            duplicateDetectedRef.current = false;
                            return;
                          }
                          focusInput(qtyRefs.current[idx]);
                        }}
                        placeholder={
                          department
                            ? `Type item code / name (${department})...`
                            : "Select a department first..."
                        }
                      />

                      {it.isCustom && it.customItemName ? (
                        <div className="space-y-1 p-2 rounded-lg bg-purple-50/70 border border-purple-200 text-xs animate-in fade-in-50">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700">
                              <Sparkles className="w-3 h-3 text-purple-600" />
                              New Item: &ldquo;{it.customItemName}&rdquo;
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleItemChange(idx, {
                                  isCustom: false,
                                  itemId: "",
                                  customItemName: "",
                                })
                              }
                              className="text-[10px] text-slate-400 hover:text-slate-600 underline"
                            >
                              Change
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Technical specifications / type / brand (optional)"
                            value={it.specifications}
                            onChange={(e) =>
                              handleItemChange(idx, { specifications: e.target.value })
                            }
                            className="w-full px-2.5 py-1 text-[11px] bg-white border border-purple-200 rounded focus:outline-none focus:border-purple-400"
                          />
                        </div>
                      ) : null}
                    </div>
                  </td>

                  {/* Qty */}
                  <td className="px-4 py-3 align-top">
                    <input
                      ref={(el) => {
                        qtyRefs.current[idx] = el;
                      }}
                      type="number"
                      min={pkgCheck?.hasPackaging ? pkgCheck.size : 1}
                      step={pkgCheck?.hasPackaging ? pkgCheck.size : 1}
                      value={it.qty}
                      onChange={(e) =>
                        handleItemChange(idx, {
                          qty: Math.max(1, parseInt(e.target.value, 10) || 1),
                        })
                      }
                      onKeyDown={(e) => {
                        if (pkgCheck?.hasPackaging && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                          e.preventDefault();
                          handleItemChange(idx, {
                            qty: stepPackagingQty(
                              it.qty,
                              pkgCheck.size,
                              e.key === "ArrowUp" ? "up" : "down"
                            ),
                          });
                          return;
                        }
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          !e.metaKey &&
                          !e.altKey
                        ) {
                          e.preventDefault();
                          if (pkgCheck && !pkgCheck.isValid) return;
                          focusInput(unitRefs.current[idx]);
                        }
                      }}
                      className={`w-full px-3 py-2 text-xs bg-white border rounded-lg focus:outline-none text-center font-bold ${
                        pkgCheck && !pkgCheck.isValid
                          ? "border-rose-500 focus:border-rose-600 text-rose-700"
                          : "border-slate-200 focus:border-blue-500"
                      }`}
                    />
                    {pkgCheck?.hasPackaging && pkgCheck.isValid && (
                      <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                        = {pkgCheck.packs} {pkgCheck.pkgUnit} ({pkgCheck.size} {pkgCheck.baseUnit}/
                        {pkgCheck.pkgUnit})
                      </p>
                    )}
                    {pkgCheck?.hasPackaging && !pkgCheck.isValid && (
                      <div className="mt-1.5 space-y-1">
                        <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 leading-tight">
                          {it.qty < pkgCheck.size
                            ? `Min ${pkgCheck.size} ${pkgCheck.baseUnit} (1 ${pkgCheck.pkgUnit})`
                            : `Must be a multiple of ${pkgCheck.size} ${pkgCheck.baseUnit}`}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {pkgCheck.recommendations.map((rec) => (
                            <button
                              key={rec.qty}
                              type="button"
                              onClick={() => handleItemChange(idx, { qty: rec.qty })}
                              className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition-colors"
                              title={`Use ${rec.label}`}
                            >
                              {rec.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Satuan */}
                  <td className="px-4 py-3 align-top">
                    <input
                      ref={(el) => {
                        unitRefs.current[idx] = el;
                      }}
                      type="text"
                      placeholder="Unit"
                      value={it.unit}
                      onChange={(e) => handleItemChange(idx, { unit: e.target.value })}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          !e.metaKey &&
                          !e.altKey
                        ) {
                          e.preventDefault();
                          focusInput(notesRefs.current[idx]);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </td>

                  {/* Catatan Baris */}
                  <td className="px-4 py-3 align-top">
                    <input
                      ref={(el) => {
                        notesRefs.current[idx] = el;
                      }}
                      type="text"
                      placeholder={
                        idx === items.length - 1
                          ? "Notes... (Enter = new row)"
                          : "Additional notes..."
                      }
                      value={it.notes}
                      onChange={(e) => handleItemChange(idx, { notes: e.target.value })}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          !e.metaKey &&
                          !e.altKey &&
                          !submitting
                        ) {
                          e.preventDefault();
                          if (idx === items.length - 1) {
                            handleAddItem();
                          } else {
                            setPendingFocusRow(idx + 1);
                          }
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                  </td>

                  {/* Aksi Hapus */}
                  <td className="px-4 py-3 align-top text-center">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => handleRemoveItem(idx)}
                      className={`p-1.5 rounded-lg transition ${
                        items.length <= 1
                          ? "text-slate-200 cursor-not-allowed"
                          : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      }`}
                      title="Delete this row (Alt+Backspace)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <span>Total: {items.length} {items.length === 1 ? "item" : "items"}</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <kbd className="inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                Alt+Backspace
              </kbd>
              <span>Delete row</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddItem}
            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item Row</span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Alt+Enter
            </kbd>
          </button>
        </div>
      </Card>

      {/* Action Footer */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-200">
        <Link href={backHref}>
          <Button variant="secondary" type="button">
            Cancel
          </Button>
        </Link>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit("DRAFT")}
            className="gap-2"
          >
            <Save className="w-4 h-4 text-slate-500" />
            <span>Save as Draft</span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Ctrl+S
            </kbd>
          </Button>

          <Button
            variant="primary"
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit("SUBMIT")}
            className="gap-2 shadow-sm"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? "Processing..."
                : isEdit
                ? "Save & Submit PR"
                : "Submit PR for Approval"}
            </span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-white/25 bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white">
              Ctrl+Enter
            </kbd>
          </Button>
        </div>
      </div>

      {/* Konfirmasi Barang Duplikat */}
      <AlertDialog
        open={duplicatePrompt !== null}
        onOpenChange={(open) => {
          if (!open) cancelDuplicatePrompt();
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Item Already Exists in Row #
              {duplicatePrompt !== null ? duplicatePrompt.existingIndex + 1 : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {duplicatePrompt
                ? `Item "${duplicatePrompt.itemLabel}" is already listed with qty ${duplicatePrompt.existingQtyDisplay}. Would you like to add (${duplicatePrompt.incrementDisplay}) to that row?`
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

      {/* Konfirmasi Hapus Baris Terisi */}
      <AlertDialog
        open={deleteConfirmRow !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirmRow(null);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete Row #{deleteConfirmRow !== null ? deleteConfirmRow + 1 : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {(() => {
                if (deleteConfirmRow === null) return null;
                const target = items[deleteConfirmRow];
                if (!target) return null;
                const matched = target.itemId
                  ? selectableItems.find((m) => m.id === target.itemId)
                  : null;
                const label = matched
                  ? `${matched.code} - ${matched.name}`
                  : target.customItemName || "Item row";
                return `Row "${label}" already contains item data. Press Enter to delete or Esc to cancel.`;
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel (Esc)</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleteConfirmRow !== null) {
                  removeRowAndFocus(deleteConfirmRow);
                }
              }}
            >
              Delete Row (Enter)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
