"use client";

import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageTitle, Card, Badge, Button } from "@/components/ui";
import {
  Plus,
  Search,
  Filter,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  ShoppingBag,
  Check,
  X,
  CheckSquare,
  Square,
  ShieldCheck,
  AlertCircle,
  Send,
  Pencil,
  Trash2,
  Calendar,
  ChevronRight,
  ArrowLeft,
  Building,
  Package,
  SlidersHorizontal,
} from "lucide-react";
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

type PRListItem = {
  id: string;
  prNumber: string;
  department: string;
  requestDate: string;
  requiredDate: string | null;
  urgency: "NORMAL" | "URGENT";
  status:
    | "DRAFT"
    | "PENDING_APPROVAL"
    | "APPROVED"
    | "REJECTED"
    | "PARTIAL_PO"
    | "ORDERED"
    | "PARTIAL_RECEIVED"
    | "COMPLETED"
    | "CONVERTED"
    | "CANCELLED";
  purposeNotes: string | null;
  attachmentUrl: string | null;
  requestedBy: { id: string; name: string; username: string };
  approvedBy?: { id: string; name: string } | null;
  rejectedBy?: { id: string; name: string } | null;
  details: Array<{
    id: string;
    qty: number;
    unit: string | null;
    customItemName: string | null;
    item?: { code: string; name: string; unit: string | null } | null;
    poDetails?: Array<{
      purchaseOrder: { id: string; poNumber: string; status: string };
    }>;
  }>;
};

const STATUS_CONFIG: Record<
  string,
  { label: string; badgeColor: "gray" | "blue" | "green" | "red" | "yellow" | "purple"; desc: string }
> = {
  DRAFT: { label: "Draft", badgeColor: "gray", desc: "Draft not yet submitted" },
  PENDING_APPROVAL: {
    label: "Pending Approval",
    badgeColor: "yellow",
    desc: "Awaiting Supervisor/Department Manager approval",
  },
  APPROVED: {
    label: "Approved (Ready for PO)",
    badgeColor: "blue",
    desc: "Department approved, ready for Purchasing",
  },
  PARTIAL_PO: {
    label: "Partially Ordered",
    badgeColor: "blue",
    desc: "Some items have been issued a PO",
  },
  ORDERED: {
    label: "Ordered (Awaiting Goods)",
    badgeColor: "purple",
    desc: "All items ordered via PO, awaiting delivery",
  },
  PARTIAL_RECEIVED: {
    label: "Partially Received",
    badgeColor: "yellow",
    desc: "Some items have arrived at the warehouse",
  },
  COMPLETED: {
    label: "Completed (Received)",
    badgeColor: "green",
    desc: "All items received in full at the warehouse",
  },
  CONVERTED: {
    label: "Converted to PO",
    badgeColor: "purple",
    desc: "Converted to PO",
  },
  REJECTED: {
    label: "Rejected",
    badgeColor: "red",
    desc: "Rejected by Supervisor/Department Manager",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeColor: "gray",
    desc: "Cancelled by requester",
  },
};

export default function PurchaseRequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 gap-3 text-muted-foreground">
          <RefreshCw className="w-5 h-5 animate-spin text-primary" />
          <span className="text-sm">Loading Purchase Requests...</span>
        </div>
      }
    >
      <PurchaseRequestsContent />
    </Suspense>
  );
}

function PurchaseRequestsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const subtabParam = searchParams.get("subtab");
  const [prs, setPrs] = useState<PRListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState("ALL");
  const [scopeTab, setScopeTab] = useState<"ALL" | "MY_PENDING" | "HISTORY">("ALL");
  const [mobileTab, setMobileTab] = useState<"PENDING" | "APPROVED" | "REJECTED">(
    tabParam === "history"
      ? subtabParam === "rejected"
        ? "REJECTED"
        : "APPROVED"
      : "PENDING"
  );

  // Selection & Bulk Approval
  const [selectedPrIds, setSelectedPrIds] = useState<Set<string>>(new Set());
  const [actionLoadingPrId, setActionLoadingPrId] = useState<string | null>(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);

  // Modals
  const [approveModal, setApproveModal] = useState<{
    isOpen: boolean;
    isBulk: boolean;
    pr?: PRListItem;
  }>({ isOpen: false, isBulk: false });

  const [rejectModal, setRejectModal] = useState<{
    isOpen: boolean;
    isBulk: boolean;
    pr?: PRListItem;
    reason: string;
  }>({ isOpen: false, isBulk: false, reason: "" });

  // Toast notification & Delete confirmation
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [deleteTargetPr, setDeleteTargetPr] = useState<PRListItem | null>(null);
  const [deletingPr, setDeletingPr] = useState(false);
  const hasInitializedScopeRef = useRef(false);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  async function loadData() {
    setLoading(true);
    try {
      const [resPr, resUser] = await Promise.all([
        fetch("/api/purchase-requests"),
        fetch("/api/user/profile").catch(() => null),
      ]);
      if (resPr.ok) {
        const data = await resPr.json();
        if (Array.isArray(data)) setPrs(data);
      }
      if (resUser && resUser.ok) {
        const u = await resUser.json();
        setCurrentUser(u);
        if (!hasInitializedScopeRef.current && u?.role === "DEPT_APPROVER") {
          hasInitializedScopeRef.current = true;
          setScopeTab(tabParam === "history" ? "HISTORY" : "MY_PENDING");
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Supervisor helpers
  const isSupervisor = currentUser?.role === "DEPT_APPROVER";

  useEffect(() => {
    if (!isSupervisor) return;
    if (tabParam === "history") {
      setScopeTab("HISTORY");
      setMobileTab(subtabParam === "rejected" ? "REJECTED" : "APPROVED");
    } else if (hasInitializedScopeRef.current) {
      setScopeTab((prev) => (prev === "HISTORY" ? "MY_PENDING" : prev));
      setMobileTab("PENDING");
    }
  }, [tabParam, subtabParam, isSupervisor]);
  const userDepts = useMemo(() => {
    return Array.isArray(currentUser?.departments) ? currentUser.departments : [];
  }, [currentUser]);

  // Apakah user berhak approve PR ini?
  const canApprovePr = (pr: PRListItem) => {
    return (
      isSupervisor &&
      pr.status === "PENDING_APPROVAL" &&
      userDepts.includes(pr.department)
    );
  };

  // Apakah user berhak menghapus PR ini?
  const canDeletePr = (pr: PRListItem) => {
    const hasLinkedPo = pr.details.some((d) => d.poDetails && d.poDetails.length > 0);
    return (
      ["DRAFT", "PENDING_APPROVAL", "REJECTED", "CANCELLED"].includes(pr.status) &&
      !hasLinkedPo &&
      (currentUser?.role === "PURCHASING" || pr.requestedBy?.id === currentUser?.id)
    );
  };

  async function handleConfirmDeletePr() {
    if (!deleteTargetPr) return;
    const target = deleteTargetPr;
    setDeletingPr(true);
    try {
      const res = await fetch(`/api/purchase-requests/${target.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "Failed to delete Purchase Request");
        setDeleteTargetPr(null);
        return;
      }

      setSelectedPrIds((prev) => {
        if (!prev.has(target.id)) return prev;
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      setDeleteTargetPr(null);
      showToast("success", `PR ${target.prNumber} deleted successfully`);
      await loadData();
    } catch (e: any) {
      showToast("error", e.message || "An error occurred while deleting the PR");
      setDeleteTargetPr(null);
    } finally {
      setDeletingPr(false);
    }
  }

  // Jumlah PR yang menunggu persetujuan supervisor login
  const myPendingCount = useMemo(() => {
    if (!isSupervisor) return 0;
    return prs.filter(canApprovePr).length;
  }, [prs, isSupervisor, userDepts]);

  const myPendingUrgentCount = useMemo(() => {
    if (!isSupervisor) return 0;
    return prs.filter((p) => canApprovePr(p) && p.urgency === "URGENT").length;
  }, [prs, isSupervisor, userDepts]);

  const mobilePrList = useMemo(() => {
    if (!isSupervisor) return [];
    const q = search.trim().toLowerCase();
    return prs.filter((p) => {
      if (mobileTab === "PENDING") {
        if (!canApprovePr(p)) return false;
      } else if (mobileTab === "APPROVED") {
        if (
          ![
            "APPROVED",
            "PARTIAL_PO",
            "ORDERED",
            "CONVERTED",
            "PARTIAL_RECEIVED",
            "COMPLETED",
          ].includes(p.status)
        ) {
          return false;
        }
        if (userDepts.length > 0 && !userDepts.includes(p.department)) return false;
      } else if (mobileTab === "REJECTED") {
        if (p.status !== "REJECTED") return false;
        if (userDepts.length > 0 && !userDepts.includes(p.department)) return false;
      }

      if (urgencyFilter !== "ALL" && p.urgency !== urgencyFilter) return false;

      if (q) {
        const matchNumber = p.prNumber.toLowerCase().includes(q);
        const matchDept = p.department.toLowerCase().includes(q);
        const matchPurpose = p.purposeNotes?.toLowerCase().includes(q);
        const matchRequester = p.requestedBy?.name?.toLowerCase().includes(q);
        const matchItems = p.details.some(
          (d) =>
            d.customItemName?.toLowerCase().includes(q) ||
            d.item?.name?.toLowerCase().includes(q) ||
            d.item?.code?.toLowerCase().includes(q)
        );
        if (!matchNumber && !matchDept && !matchPurpose && !matchRequester && !matchItems) {
          return false;
        }
      }

      return true;
    });
  }, [prs, isSupervisor, userDepts, mobileTab, urgencyFilter, search]);

  // Stats calculation
  const stats = useMemo(() => {
    return {
      total: prs.length,
      pending: prs.filter((p) => p.status === "PENDING_APPROVAL").length,
      approved: prs.filter((p) => p.status === "APPROVED").length,
      urgent: prs.filter(
        (p) => p.urgency === "URGENT" && !["COMPLETED", "CONVERTED", "CANCELLED"].includes(p.status)
      ).length,
      completed: prs.filter((p) => p.status === "COMPLETED" || p.status === "CONVERTED").length,
    };
  }, [prs]);

  // Unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    prs.forEach((p) => {
      if (p.department) set.add(p.department);
    });
    return Array.from(set).sort();
  }, [prs]);

  // Filtered list
  const filtered = useMemo(() => {
    return prs.filter((p) => {
      if (scopeTab === "MY_PENDING" && !canApprovePr(p)) return false;
      if (scopeTab === "HISTORY" && p.status === "PENDING_APPROVAL") return false;
      if (statusFilter === "COMPLETED") {
        if (p.status !== "COMPLETED" && p.status !== "CONVERTED") return false;
      } else if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      if (deptFilter !== "ALL" && p.department !== deptFilter) return false;
      if (urgencyFilter !== "ALL" && p.urgency !== urgencyFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchNumber = p.prNumber.toLowerCase().includes(q);
        const matchDept = p.department.toLowerCase().includes(q);
        const matchPurpose = p.purposeNotes?.toLowerCase().includes(q);
        const matchRequester = p.requestedBy?.name?.toLowerCase().includes(q);
        const matchItems = p.details.some(
          (d) =>
            d.customItemName?.toLowerCase().includes(q) ||
            d.item?.name?.toLowerCase().includes(q) ||
            d.item?.code?.toLowerCase().includes(q)
        );
        if (!matchNumber && !matchDept && !matchPurpose && !matchRequester && !matchItems) {
          return false;
        }
      }
      return true;
    });
  }, [prs, scopeTab, statusFilter, deptFilter, urgencyFilter, search, isSupervisor, userDepts]);

  // List PR yang eligible untuk di-bulk approve dari hasil filter saat ini
  const eligibleInFiltered = useMemo(() => {
    return filtered.filter(canApprovePr);
  }, [filtered, isSupervisor, userDepts]);

  const allEligibleSelected =
    eligibleInFiltered.length > 0 &&
    eligibleInFiltered.every((p) => selectedPrIds.has(p.id));

  const someEligibleSelected =
    eligibleInFiltered.some((p) => selectedPrIds.has(p.id)) && !allEligibleSelected;

  // Toggle Single Selection
  const toggleSelectPr = (id: string) => {
    setSelectedPrIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Toggle Select All Eligible
  const toggleSelectAllEligible = () => {
    if (allEligibleSelected) {
      setSelectedPrIds((prev) => {
        const next = new Set(prev);
        eligibleInFiltered.forEach((p) => next.delete(p.id));
        return next;
      });
    } else {
      setSelectedPrIds((prev) => {
        const next = new Set(prev);
        eligibleInFiltered.forEach((p) => next.add(p.id));
        return next;
      });
    }
  };

  // Eksekusi Single Approve
  const handleSingleApprove = async (prId: string) => {
    setActionLoadingPrId(prId);
    try {
      const res = await fetch(`/api/purchase-requests/${prId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to approve PR");
      }

      showToast("success", `Purchase Request approved successfully!`);
      // Update local state instan
      setPrs((prev) =>
        prev.map((item) =>
          item.id === prId ? { ...item, status: "APPROVED", approvedBy: currentUser } : item
        )
      );
      setSelectedPrIds((prev) => {
        const next = new Set(prev);
        next.delete(prId);
        return next;
      });
      setApproveModal({ isOpen: false, isBulk: false });
    } catch (err: any) {
      showToast("error", err.message || "An error occurred");
    } finally {
      setActionLoadingPrId(null);
    }
  };

  // Eksekusi Single Reject
  const handleSingleReject = async (prId: string, reason: string) => {
    if (!reason || reason.trim() === "") {
      showToast("error", "Rejection reason is required");
      return;
    }
    setActionLoadingPrId(prId);
    try {
      const res = await fetch(`/api/purchase-requests/${prId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "REJECT", reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reject PR");
      }

      showToast("success", `Purchase Request has been rejected.`);
      setPrs((prev) =>
        prev.map((item) =>
          item.id === prId ? { ...item, status: "REJECTED", rejectedBy: currentUser } : item
        )
      );
      setSelectedPrIds((prev) => {
        const next = new Set(prev);
        next.delete(prId);
        return next;
      });
      setRejectModal({ isOpen: false, isBulk: false, reason: "" });
    } catch (err: any) {
      showToast("error", err.message || "An error occurred");
    } finally {
      setActionLoadingPrId(null);
    }
  };

  // Eksekusi Bulk Approve
  const handleBulkApprove = async () => {
    if (selectedPrIds.size === 0) return;
    setIsBatchProcessing(true);
    try {
      const ids = Array.from(selectedPrIds);
      const res = await fetch(`/api/purchase-requests/batch-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prIds: ids, action: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to approve selected PRs");
      }

      showToast("success", data.message || `Successfully approved ${ids.length} PR(s).`);
      const approvedSet = new Set(data.approvedIds || ids);
      setPrs((prev) =>
        prev.map((p) =>
          approvedSet.has(p.id) ? { ...p, status: "APPROVED", approvedBy: currentUser } : p
        )
      );
      setSelectedPrIds(new Set());
      setApproveModal({ isOpen: false, isBulk: false });
    } catch (err: any) {
      showToast("error", err.message || "Batch approval failed");
    } finally {
      setIsBatchProcessing(false);
    }
  };

  // Eksekusi Bulk Reject
  const handleBulkReject = async () => {
    if (selectedPrIds.size === 0) return;
    if (!rejectModal.reason || rejectModal.reason.trim() === "") {
      showToast("error", "Rejection reason is required");
      return;
    }
    setIsBatchProcessing(true);
    try {
      const ids = Array.from(selectedPrIds);
      const res = await fetch(`/api/purchase-requests/batch-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prIds: ids,
          action: "REJECT",
          reason: rejectModal.reason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reject selected PRs");
      }

      showToast("success", data.message || `${ids.length} PR(s) rejected.`);
      const rejectedSet = new Set(data.rejectedIds || ids);
      setPrs((prev) =>
        prev.map((p) =>
          rejectedSet.has(p.id) ? { ...p, status: "REJECTED", rejectedBy: currentUser } : p
        )
      );
      setSelectedPrIds(new Set());
      setRejectModal({ isOpen: false, isBulk: false, reason: "" });
    } catch (err: any) {
      showToast("error", err.message || "Batch rejection failed");
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const canCreatePR =
    !currentUser ||
    ["ADMIN_PRODUKSI", "ADMIN_INDIRECT", "PURCHASING", "DEPT_APPROVER"].includes(
      currentUser.role
    );

  // List PR terpilih untuk modal
  const selectedPrObjects = useMemo(() => {
    return prs.filter((p) => selectedPrIds.has(p.id));
  }, [prs, selectedPrIds]);

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Notifikasi */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium animate-in slide-in-from-top-3 duration-200 ${
            toast.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded-md hover:bg-black/5 text-slate-400 hover:text-slate-600 ml-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={isSupervisor ? "hidden md:block" : undefined}>
        <PageTitle
          title="Purchase Requests (PR)"
          subtitle="Department purchase requests to be processed by Purchasing"
          breadcrumb={["Purchasing", "Purchase Requests"]}
          action={
            canCreatePR ? (
              <Link href="/purchasing/purchase-requests/new">
                <Button variant="primary" className="gap-2 shadow-xs">
                  <Plus className="w-4 h-4" />
                  New PR
                </Button>
              </Link>
            ) : null
          }
        />
      </div>

      {/* Screen 2 — Supervisor Mobile Daftar Persetujuan (< md) */}
      {isSupervisor && (
        <div className="md:hidden space-y-4">
          {/* Native-style Top Bar */}
          <div className="flex items-center justify-between gap-2 -mx-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link href="/department">
                <button
                  type="button"
                  aria-label="Back to Home"
                  className="min-h-10 min-w-10 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              </Link>
              <h1 className="text-base font-bold text-foreground truncate">PR Approvals</h1>
            </div>

            {canCreatePR && (
              <Link href="/purchasing/purchase-requests/new" className="shrink-0">
                <button
                  type="button"
                  className="min-h-9 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-primary" />
                  <span>New PR</span>
                </button>
              </Link>
            )}
          </div>

          {/* 3-Segment Pill Tabs (Pending / Disetujui / Ditolak) */}
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-muted/60 border border-border p-1">
            <button
              type="button"
              onClick={() => {
                setMobileTab("PENDING");
                setScopeTab("MY_PENDING");
                if (tabParam === "history") {
                  router.replace("/purchasing/purchase-requests");
                }
              }}
              className={`min-h-9 px-2 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mobileTab === "PENDING"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Pending ({myPendingCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileTab("APPROVED");
                setScopeTab("HISTORY");
                if (tabParam !== "history") {
                  router.replace("/purchasing/purchase-requests?tab=history");
                }
              }}
              className={`min-h-9 px-2 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mobileTab === "APPROVED"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Approved
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileTab("REJECTED");
                setScopeTab("HISTORY");
                if (tabParam !== "history") {
                  router.replace("/purchasing/purchase-requests?tab=history&subtab=rejected");
                }
              }}
              className={`min-h-9 px-2 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mobileTab === "REJECTED"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Rejected
            </button>
          </div>

          {/* Search + Urgency Filter Button */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder="Search PR No., department, or purpose..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-h-10 pl-9 pr-3 py-2 text-xs bg-card text-foreground border border-border rounded-xl focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setUrgencyFilter((prev) => (prev === "URGENT" ? "ALL" : "URGENT"))
              }
              title={urgencyFilter === "URGENT" ? "Show all priorities" : "Filter Urgent only"}
              aria-label="Priority Filter"
              className={`min-h-10 min-w-10 p-2 rounded-xl border transition inline-flex items-center justify-center cursor-pointer shrink-0 ${
                urgencyFilter === "URGENT"
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile PR Cards */}
          {loading ? (
            <div className="flex items-center justify-center py-14 gap-2.5 text-muted-foreground">
              <RefreshCw className="w-5 h-5 animate-spin text-primary" />
              <span className="text-xs">Loading approvals...</span>
            </div>
          ) : mobilePrList.length === 0 ? (
            <div className="rounded-2xl bg-card border border-border p-8 text-center space-y-2">
              <FileText className="w-8 h-8 text-muted-foreground mx-auto opacity-70" />
              <h3 className="text-sm font-semibold text-foreground">
                {mobileTab === "PENDING"
                  ? "No PRs pending approval"
                  : mobileTab === "APPROVED"
                  ? "No approved PRs yet"
                  : "No rejected PRs yet"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {mobileTab === "PENDING"
                  ? "All requests from your department have been processed."
                  : "Matching requests will appear here."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mobilePrList.map((pr) => {
                const isUrgent = pr.urgency === "URGENT";
                const firstItem = pr.details[0]?.item?.name || pr.details[0]?.customItemName;
                const purposeLine = pr.purposeNotes || firstItem || "Purchase Request";
                const dateTarget = pr.requiredDate || pr.requestDate;

                return (
                  <Link
                    key={pr.id}
                    href={`/purchasing/purchase-requests/${pr.id}`}
                    className="block rounded-2xl bg-card text-card-foreground border border-border p-4 hover:border-foreground/25 active:scale-[0.99] transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">
                        {pr.prNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                          isUrgent
                            ? "bg-rose-500/15 text-rose-500 dark:text-rose-400 border-rose-500/30"
                            : "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30"
                        }`}
                      >
                        {isUrgent ? "Urgent" : "Normal"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 mt-2.5">
                      <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                        <p className="font-semibold text-foreground flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{pr.department}</span>
                        </p>
                        <p className="truncate flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{purposeLine}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 shrink-0" />
                          <span>{pr.details.length} {pr.details.length === 1 ? "item" : "items"}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {pr.requiredDate ? "Required: " : "Submitted: "}
                            {new Date(dateTarget).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Non-Supervisor Mobile Compact Summary Strip (2 Cards) */}
      {!isSupervisor && (
        <div className="grid grid-cols-2 gap-2.5 md:hidden">
        <button
          type="button"
          onClick={() => {
            if (isSupervisor) {
              setScopeTab("MY_PENDING");
              setStatusFilter("ALL");
            } else {
              setStatusFilter((prev) =>
                prev === "PENDING_APPROVAL" && urgencyFilter === "ALL" ? "ALL" : "PENDING_APPROVAL"
              );
            }
            setUrgencyFilter("ALL");
          }}
          className={`text-left p-3.5 rounded-2xl bg-card text-card-foreground border transition cursor-pointer ${
            (isSupervisor ? scopeTab === "MY_PENDING" : statusFilter === "PENDING_APPROVAL")
              ? "ring-2 ring-amber-500/35 border-amber-500/60"
              : "border-border"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground truncate">
              Pending Approval
            </span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1">
            {(isSupervisor ? myPendingCount : stats.pending).toLocaleString("id-ID")}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isSupervisor) setScopeTab("ALL");
            setStatusFilter("ALL");
            setUrgencyFilter("ALL");
          }}
          className={`text-left p-3.5 rounded-2xl bg-card text-card-foreground border transition cursor-pointer ${
            (!isSupervisor || scopeTab === "ALL") && statusFilter === "ALL" && urgencyFilter === "ALL"
              ? "ring-2 ring-indigo-500/30 border-indigo-500/50"
              : "border-border"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground truncate">
              Total PRs
            </span>
            <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1">
            {stats.total.toLocaleString("id-ID")}
          </p>
        </button>
      </div>
      )}

      {/* Desktop KPI Cards */}
      <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          {
            key: "TOTAL",
            label: "Total PRs",
            value: stats.total,
            sub: "All registered PRs",
            icon: FileText,
            color: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
            activeRing: "ring-2 ring-indigo-500/30 border-indigo-500/50",
            isSelected: statusFilter === "ALL" && urgencyFilter === "ALL",
            onClick: () => {
              setStatusFilter("ALL");
              setUrgencyFilter("ALL");
            },
          },
          {
            key: "PENDING_APPROVAL",
            label: "Pending Approval",
            value: stats.pending,
            sub: "Dept Supervisor / Manager",
            icon: Clock,
            color: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20",
            activeRing: "ring-2 ring-amber-500/30 border-amber-500/50",
            isSelected: statusFilter === "PENDING_APPROVAL" && urgencyFilter === "ALL",
            onClick: () => {
              setStatusFilter((prev) => (prev === "PENDING_APPROVAL" && urgencyFilter === "ALL" ? "ALL" : "PENDING_APPROVAL"));
              setUrgencyFilter("ALL");
            },
          },
          {
            key: "APPROVED",
            label: "Ready for PO",
            value: stats.approved,
            sub: "Purchasing queue",
            icon: ShoppingBag,
            color: "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20",
            activeRing: "ring-2 ring-blue-500/30 border-blue-500/50",
            isSelected: statusFilter === "APPROVED" && urgencyFilter === "ALL",
            onClick: () => {
              setStatusFilter((prev) => (prev === "APPROVED" && urgencyFilter === "ALL" ? "ALL" : "APPROVED"));
              setUrgencyFilter("ALL");
            },
          },
          {
            key: "URGENT",
            label: "Urgent Requests",
            value: stats.urgent,
            sub: "High priority",
            icon: AlertTriangle,
            color: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20",
            activeRing: "ring-2 ring-rose-500/30 border-rose-500/50",
            isSelected: urgencyFilter === "URGENT",
            onClick: () => {
              setUrgencyFilter((prev) => (prev === "URGENT" ? "ALL" : "URGENT"));
              setStatusFilter("ALL");
            },
          },
          {
            key: "COMPLETED",
            label: "Completed (Received)",
            value: stats.completed,
            sub: "Fully received",
            icon: CheckCircle2,
            color: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
            activeRing: "ring-2 ring-emerald-500/30 border-emerald-500/50",
            isSelected: statusFilter === "COMPLETED" && urgencyFilter === "ALL",
            onClick: () => {
              setStatusFilter((prev) => (prev === "COMPLETED" && urgencyFilter === "ALL" ? "ALL" : "COMPLETED"));
              setUrgencyFilter("ALL");
            },
          },
        ].map((k) => {
          const IconComp = k.icon;
          return (
            <button
              key={k.key}
              type="button"
              onClick={k.onClick}
              aria-pressed={k.isSelected}
              className={`text-left p-4 rounded-2xl bg-card text-card-foreground border cursor-pointer transition-all duration-150 hover:shadow-sm ${
                k.isSelected ? k.activeRing : "border-border hover:border-foreground/20"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground font-medium mb-1 truncate">
                    {k.label}
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    {k.value.toLocaleString("id-ID")}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    {k.sub}
                  </p>
                </div>
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${k.color}`}
                >
                  <IconComp className="w-5 h-5" aria-hidden="true" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Supervisor Focused Action Tabs (Desktop) */}
      {isSupervisor && (
        <div className="hidden md:flex items-center gap-1.5 p-1 bg-muted rounded-2xl w-fit border border-border">
          <button
            type="button"
            onClick={() => setScopeTab("MY_PENDING")}
            className={`min-h-11 sm:min-h-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${
              scopeTab === "MY_PENDING"
                ? "bg-amber-600 text-white shadow-xs"
                : "text-amber-700 dark:text-amber-300 hover:bg-amber-500/15"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Pending Approval</span>
            {myPendingCount > 0 ? (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                  scopeTab === "MY_PENDING"
                    ? "bg-amber-800 text-white"
                    : "bg-amber-500/25 text-amber-800 dark:text-amber-200 animate-pulse"
                }`}
              >
                {myPendingCount}
              </span>
            ) : (
              <span className="text-[10px] font-normal opacity-75">0</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setScopeTab("ALL")}
            className={`min-h-11 sm:min-h-0 px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${
              scopeTab === "ALL"
                ? "bg-card text-foreground shadow-xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>All PRs</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-muted-foreground/15 text-foreground font-mono">
              {prs.length}
            </span>
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <Card className={isSupervisor ? "hidden md:block" : undefined} bodyClassName="!p-3.5 sm:!p-4">
        <div className="flex flex-col md:flex-row gap-2.5 sm:gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 md:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search PR No., Dept, Item, or Purpose..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-11 sm:min-h-0 pl-9 pr-4 py-2 text-sm bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-10 sm:min-h-0 px-3 py-2 text-xs font-medium bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-primary"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved (Ready for PO)</option>
              <option value="PARTIAL_PO">Partially Ordered</option>
              <option value="ORDERED">Ordered (Awaiting Goods)</option>
              <option value="PARTIAL_RECEIVED">Partially Received</option>
              <option value="COMPLETED">Completed (Received)</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            {/* Department Filter */}
            {departments.length > 0 && (
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="min-h-10 sm:min-h-0 px-3 py-2 text-xs font-medium bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}

            {/* Urgency Filter */}
            <select
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value)}
              className="min-h-10 sm:min-h-0 px-3 py-2 text-xs font-medium bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-primary"
            >
              <option value="ALL">All Priorities</option>
              <option value="NORMAL">Normal</option>
              <option value="URGENT">Urgent</option>
            </select>

            <button
              type="button"
              onClick={loadData}
              className="min-h-10 sm:min-h-0 px-3 py-2 flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground bg-muted hover:bg-muted/80 rounded-xl transition cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
              <span className="sm:hidden">Refresh</span>
            </button>
          </div>
        </div>
      </Card>

      {/* List / Table */}
      <Card className={`overflow-hidden ${isSupervisor ? "hidden md:block" : ""}`}>
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3 text-muted-foreground">
            <RefreshCw className="w-5 h-5 animate-spin text-primary" />
            <span className="text-sm">Loading Purchase Requests...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-3">
              <FileText className="w-7 h-7" />
            </div>
            <h3 className="text-base font-semibold text-foreground">No Purchase Requests</h3>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              {scopeTab === "MY_PENDING"
                ? "All Purchase Requests from your department have been processed or none have been submitted yet."
                : search || statusFilter !== "ALL" || deptFilter !== "ALL"
                ? "No PRs match your current filters."
                : "No Purchase Requests have been created yet."}
            </p>
            {canCreatePR && (
              <Link href="/purchasing/purchase-requests/new" className="mt-4">
                <Button variant="primary" className="gap-1.5 text-xs !py-2 !px-3.5">
                  <Plus className="w-3.5 h-3.5" />
                  Create PR Now
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card Feed (< md) */}
            <div className="md:hidden divide-y divide-border">
              {filtered.map((pr) => {
                const cfg = STATUS_CONFIG[pr.status] || {
                  label: pr.status,
                  badgeColor: "gray" as const,
                };
                const isUrgent = pr.urgency === "URGENT";
                const isEligible = canApprovePr(pr);
                const previewItems = pr.details.slice(0, 3);
                const remainingCount = Math.max(0, pr.details.length - previewItems.length);
                const canEditThis =
                  ["DRAFT", "PENDING_APPROVAL"].includes(pr.status) &&
                  (currentUser?.role === "PURCHASING" ||
                    pr.requestedBy?.id === currentUser?.id);

                return (
                  <div
                    key={pr.id}
                    className={`p-4 space-y-3 transition-colors ${
                      isEligible ? "bg-amber-500/5" : "bg-card"
                    }`}
                  >
                    <div
                      onClick={() => router.push(`/purchasing/purchase-requests/${pr.id}`)}
                      className="space-y-2.5 cursor-pointer"
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-sm text-foreground">
                              {pr.prNumber}
                            </span>
                            {isUrgent && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                <AlertTriangle className="w-3 h-3" />
                                URGENT
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-1">
                            <span className="font-semibold text-foreground">{pr.department}</span>
                            <span>•</span>
                            <span>{pr.requestedBy?.name}</span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <Badge color={cfg.badgeColor}>{cfg.label}</Badge>
                        </div>
                      </div>

                      {/* Dates */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          Submitted:{" "}
                          {new Date(pr.requestDate).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        {pr.requiredDate && (
                          <span>
                            Target:{" "}
                            <strong className="text-foreground">
                              {new Date(pr.requiredDate).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </strong>
                          </span>
                        )}
                      </div>

                      {/* Item Preview Box */}
                      <div className="rounded-xl bg-muted/40 border border-border p-3 space-y-1.5">
                        <div className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
                          <span>Requested Items ({pr.details.length} {pr.details.length === 1 ? "item" : "items"})</span>
                          {isEligible && (
                            <span className="text-amber-700 dark:text-amber-300 font-bold">
                              Awaiting Your Approval
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {previewItems.map((d) => {
                            const itemName = d.item?.name || d.customItemName || "Item";
                            const unitLabel = d.unit || d.item?.unit || "Pcs";
                            return (
                              <div
                                key={d.id}
                                className="flex items-start justify-between gap-3 text-xs"
                              >
                                <span className="text-foreground font-medium leading-snug break-words min-w-0">
                                  {itemName}
                                </span>
                                <span className="font-bold text-foreground shrink-0 whitespace-nowrap">
                                  {d.qty} {unitLabel}
                                </span>
                              </div>
                            );
                          })}
                          {remainingCount > 0 && (
                            <p className="text-[11px] text-primary font-semibold pt-0.5">
                              +{remainingCount} more {remainingCount === 1 ? "item" : "items"}
                            </p>
                          )}
                        </div>
                        {pr.purposeNotes && (
                          <p className="text-[11px] text-muted-foreground pt-1.5 border-t border-border/70 break-words">
                            Purpose: {pr.purposeNotes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Touch-friendly Actions */}
                    <div className="space-y-2 pt-0.5">
                      {isEligible && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={actionLoadingPrId === pr.id}
                            onClick={() =>
                              setRejectModal({
                                isOpen: true,
                                isBulk: false,
                                pr,
                                reason: "",
                              })
                            }
                            className="min-h-11 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <X className="w-4 h-4 stroke-[2.5]" />
                            <span>Reject</span>
                          </button>

                          <button
                            type="button"
                            disabled={actionLoadingPrId === pr.id}
                            onClick={() =>
                              setApproveModal({ isOpen: true, isBulk: false, pr })
                            }
                            className="min-h-11 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                          >
                            {actionLoadingPrId === pr.id ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <Check className="w-4 h-4 stroke-[3]" />
                            )}
                            <span>Approve</span>
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/purchasing/purchase-requests/${pr.id}`}
                          className="flex-1 min-w-[120px]"
                        >
                          <button
                            type="button"
                            className="w-full min-h-11 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4 text-muted-foreground" />
                            <span>View Details</span>
                          </button>
                        </Link>

                        {canEditThis && (
                          <Link href={`/purchasing/purchase-requests/${pr.id}/edit`}>
                            <button
                              type="button"
                              className="min-h-11 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                              <span>Edit</span>
                            </button>
                          </Link>
                        )}

                        {canDeletePr(pr) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetPr(pr)}
                            className="min-h-11 px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/90 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  {/* Checkbox Column untuk Supervisor */}
                  {isSupervisor && (
                    <th className="w-10 px-3 py-3 text-center">
                      <div className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={allEligibleSelected}
                          ref={(input) => {
                            if (input) input.indeterminate = someEligibleSelected;
                          }}
                          onChange={toggleSelectAllEligible}
                          disabled={eligibleInFiltered.length === 0}
                          title={
                            eligibleInFiltered.length > 0
                              ? "Select all PRs awaiting your approval"
                              : "No PRs awaiting your approval on this page"
                          }
                          className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </div>
                    </th>
                  )}
                  <th className="px-4 py-3">PR No. &amp; Date</th>
                  <th className="px-4 py-3">Department &amp; Requester</th>
                  <th className="px-4 py-3">Priority &amp; Target Date</th>
                  <th className="px-4 py-3">Request Summary</th>
                  <th className="px-4 py-3">PR Status</th>
                  <th className="px-4 py-3">PO Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((pr) => {
                  const cfg = STATUS_CONFIG[pr.status] || {
                    label: pr.status,
                    badgeColor: "gray",
                  };
                  const isUrgent = pr.urgency === "URGENT";
                  const isEligible = canApprovePr(pr);
                  const isSelected = selectedPrIds.has(pr.id);

                  // Check linked POs
                  const linkedPOs: Array<{ id: string; poNumber: string; status: string }> = [];
                  pr.details.forEach((d) => {
                    d.poDetails?.forEach((pod) => {
                      if (!linkedPOs.some((x) => x.id === pod.purchaseOrder.id)) {
                        linkedPOs.push(pod.purchaseOrder);
                      }
                    });
                  });

                  return (
                    <tr
                      key={pr.id}
                      className={`transition-colors cursor-pointer group ${
                        isSelected
                          ? "bg-blue-50/70 hover:bg-blue-50"
                          : isEligible
                          ? "bg-amber-50/30 hover:bg-amber-50/60"
                          : "hover:bg-slate-50/70"
                      }`}
                      onClick={() => router.push(`/purchasing/purchase-requests/${pr.id}`)}
                    >
                      {/* Checkbox Cell */}
                      {isSupervisor && (
                        <td
                          className="px-3 py-3.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center">
                            {isEligible ? (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectPr(pr.id)}
                                className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                              />
                            ) : (
                              <span className="text-slate-300 text-xs">—</span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* No PR & Tanggal */}
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-800 text-sm group-hover:text-blue-600 transition-colors flex items-center gap-1.5">
                          {pr.prNumber}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {new Date(pr.requestDate).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </td>

                      {/* Departemen & Pemohon */}
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                          {pr.department}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-1">
                          By:{" "}
                          <span className="font-medium text-slate-700">
                            {pr.requestedBy?.name}
                          </span>
                        </div>
                      </td>

                      {/* Urgensi & Target */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {isUrgent ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">
                              <AlertTriangle className="w-3 h-3" />
                              URGENT
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                              Normal
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Target:{" "}
                          {pr.requiredDate
                            ? new Date(pr.requiredDate).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </div>
                      </td>

                      {/* Rincian Kebutuhan */}
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="font-medium text-slate-800 text-xs">
                          {pr.details.length} {pr.details.length === 1 ? "Item" : "Items"}
                        </div>
                        <div
                          className="text-[11px] text-slate-500 truncate mt-0.5"
                          title={pr.purposeNotes || ""}
                        >
                          {pr.purposeNotes || "—"}
                        </div>
                      </td>

                      {/* Status PR */}
                      <td className="px-4 py-3.5">
                        <Badge color={cfg.badgeColor}>{cfg.label}</Badge>
                        {isEligible && (
                          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 mt-1.5">
                            <Clock className="w-2.5 h-2.5 text-amber-700" />
                            <span>Needs Your Approval</span>
                          </div>
                        )}
                        {pr.status === "PENDING_APPROVAL" && !isEligible && (
                          <div className="text-[10px] text-amber-600 mt-1">
                            Awaiting SPV {pr.department}
                          </div>
                        )}
                        {pr.status === "APPROVED" && (
                          <div className="text-[10px] text-blue-600 mt-1">Ready for PO</div>
                        )}
                      </td>

                      {/* Status PO */}
                      <td className="px-4 py-3.5">
                        {linkedPOs.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {linkedPOs.map((po) => (
                              <Link
                                key={po.id}
                                href={`/purchasing/purchase-orders/${po.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="font-mono text-xs text-blue-600 hover:underline flex items-center gap-1"
                              >
                                {po.poNumber}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No PO yet</span>
                        )}
                      </td>

                      {/* Aksi Kolom */}
                      <td className="px-4 py-3.5 text-right">
                        <div
                          className="flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Quick Inline Action untuk Supervisor */}
                          {isEligible && (
                            <>
                              <button
                                type="button"
                                disabled={actionLoadingPrId === pr.id}
                                onClick={() =>
                                  setApproveModal({ isOpen: true, isBulk: false, pr })
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition flex items-center gap-1 shadow-2xs cursor-pointer"
                                title="Approve this PR"
                              >
                                {actionLoadingPrId === pr.id ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-emerald-700 stroke-[3]" />
                                )}
                                <span>Approve</span>
                              </button>

                              <button
                                type="button"
                                disabled={actionLoadingPrId === pr.id}
                                onClick={() =>
                                  setRejectModal({
                                    isOpen: true,
                                    isBulk: false,
                                    pr,
                                    reason: "",
                                  })
                                }
                                className="px-2 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition flex items-center gap-1 cursor-pointer"
                                title="Reject this PR"
                              >
                                <X className="w-3.5 h-3.5 text-rose-600 stroke-[2.5]" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}

                          {["DRAFT", "PENDING_APPROVAL"].includes(pr.status) &&
                            (currentUser?.role === "PURCHASING" ||
                              pr.requestedBy?.id === currentUser?.id) && (
                              <Link href={`/purchasing/purchase-requests/${pr.id}/edit`}>
                                <button
                                  type="button"
                                  className="px-2.5 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-200 transition flex items-center gap-1 cursor-pointer"
                                  title="Edit Purchase Request"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                              </Link>
                            )}

                          {canDeletePr(pr) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTargetPr(pr)}
                              className="px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/15 rounded-lg border border-rose-500/30 transition flex items-center gap-1 cursor-pointer"
                              title="Delete Purchase Request"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          )}

                          <Link href={`/purchasing/purchase-requests/${pr.id}`}>
                            <button
                              type="button"
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg border border-slate-200 transition flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Details
                            </button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>

      {/* Floating Bulk Action Bar */}
      {selectedPrIds.size > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] sm:w-auto max-w-xl bg-slate-900/95 text-white px-4 sm:px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5 sm:gap-3.5 animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
            <span className="w-6 h-6 rounded-full bg-blue-500/30 text-blue-400 flex items-center justify-center text-xs font-bold font-mono">
              {selectedPrIds.size}
            </span>
            <span className="text-xs font-medium text-slate-200">PR(s) Selected</span>
          </div>

          <button
            onClick={() => setApproveModal({ isOpen: true, isBulk: true })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approve Selected ({selectedPrIds.size})</span>
          </button>

          <button
            onClick={() => setRejectModal({ isOpen: true, isBulk: true, reason: "" })}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-semibold rounded-xl transition border border-rose-500/40 cursor-pointer"
          >
            <XCircle className="w-4 h-4" />
            <span>Reject Selected</span>
          </button>

          <button
            onClick={() => setSelectedPrIds(new Set())}
            className="text-xs text-slate-400 hover:text-white px-2 py-1 transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Modal Konfirmasi Persetujuan (Single & Bulk) */}
      {approveModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-card text-card-foreground rounded-2xl shadow-2xl border border-border w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-foreground">
                  {approveModal.isBulk
                    ? `Approve ${selectedPrIds.size} Selected Purchase Requests?`
                    : `Approve Purchase Request ${approveModal.pr?.prNumber}?`}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Once approved, this Purchase Request will be routed to the Purchasing queue for
                  Purchase Order (PO) creation.
                </p>
              </div>
            </div>

            {/* Ringkasan Daftar PR */}
            <div className="bg-muted/40 border border-border rounded-xl p-3 max-h-52 overflow-y-auto space-y-2">
              {approveModal.isBulk ? (
                selectedPrObjects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-xs py-1 px-1 border-b border-border last:border-b-0"
                  >
                    <div>
                      <span className="font-mono font-bold text-foreground">{p.prNumber}</span>
                      <span className="text-muted-foreground ml-2">({p.department})</span>
                    </div>
                    <span className="text-muted-foreground font-medium">
                      {p.details.length} items • {p.requestedBy.name}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs space-y-1.5 text-foreground">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">PR Number:</span>
                    <span className="font-mono font-bold">{approveModal.pr?.prNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Department:</span>
                    <span className="font-semibold">{approveModal.pr?.department}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Requester:</span>
                    <span>{approveModal.pr?.requestedBy.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Item Count:</span>
                    <span className="font-bold">{approveModal.pr?.details.length} Items</span>
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={isBatchProcessing || !!actionLoadingPrId}
                onClick={() => setApproveModal({ isOpen: false, isBulk: false })}
                className="text-xs min-h-10 sm:min-h-0 !py-2 !px-3.5"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={isBatchProcessing || !!actionLoadingPrId}
                onClick={() => {
                  if (approveModal.isBulk) {
                    handleBulkApprove();
                  } else if (approveModal.pr) {
                    handleSingleApprove(approveModal.pr.id);
                  }
                }}
                className="gap-1.5 text-xs min-h-10 sm:min-h-0 !py-2 !px-4 !bg-emerald-600 hover:!bg-emerald-700 !border-emerald-600"
              >
                {isBatchProcessing || !!actionLoadingPrId ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Yes, Approve Now</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Penolakan (Single & Bulk) */}
      {rejectModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-card text-card-foreground rounded-2xl shadow-2xl border border-border w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-foreground">
                  {rejectModal.isBulk
                    ? `Reject ${selectedPrIds.size} Selected Purchase Requests?`
                    : `Reject Purchase Request ${rejectModal.pr?.prNumber}?`}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Please provide a reason for rejection so the requester can revise or understand
                  why the request was declined.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                Rejection Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectModal.reason}
                onChange={(e) =>
                  setRejectModal((prev) => ({ ...prev, reason: e.target.value }))
                }
                placeholder="e.g. Unclear specifications, insufficient department budget this month, or stock is still available in warehouse."
                className="w-full text-xs p-3 bg-background text-foreground border border-input rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={isBatchProcessing || !!actionLoadingPrId}
                onClick={() =>
                  setRejectModal({ isOpen: false, isBulk: false, reason: "" })
                }
                className="text-xs min-h-10 sm:min-h-0 !py-2 !px-3.5"
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={isBatchProcessing || !!actionLoadingPrId}
                onClick={() => {
                  if (rejectModal.isBulk) {
                    handleBulkReject();
                  } else if (rejectModal.pr) {
                    handleSingleReject(rejectModal.pr.id, rejectModal.reason);
                  }
                }}
                className="gap-1.5 text-xs min-h-10 sm:min-h-0 !py-2 !px-4"
              >
                {isBatchProcessing || !!actionLoadingPrId ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
                <span>Reject PR</span>
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Dialog Konfirmasi Hapus PR (shadcn/ui) */}
      <AlertDialog
        open={deleteTargetPr !== null}
        onOpenChange={(open) => {
          if (!deletingPr && !open) setDeleteTargetPr(null);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete Purchase Request {deleteTargetPr?.prNumber}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTargetPr
                ? deleteTargetPr.status === "PENDING_APPROVAL"
                  ? `PR from ${deleteTargetPr.department} (${deleteTargetPr.details.length} items) has not been approved by a Supervisor and will be permanently deleted. This action cannot be undone.`
                  : `PR from ${deleteTargetPr.department} (${deleteTargetPr.details.length} items) will be permanently deleted. This action cannot be undone.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingPr}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingPr}
              onClick={handleConfirmDeletePr}
            >
              {deletingPr ? "Deleting..." : "Yes, Delete PR"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
