"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageTitle, Card, Badge, Button } from "@/components/ui";
import {
  ArrowLeft,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShoppingBag,
  Send,
  Trash2,
  Edit,
  ExternalLink,
  User,
  Building,
  Calendar,
  Layers,
  Sparkles,
  Printer,
  Truck,
  PackageCheck,
  Package,
  Boxes,
  AlertCircle,
  Check,
  UserCheck,
  CheckSquare,
  Award,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  FileSignature,
  History,
  MoreVertical,
  MoreHorizontal,
  Search,
  Paperclip,
  X,
} from "lucide-react";
import { PR_STATUS_LABEL } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

type DeliveryRecord = {
  id: string;
  deliveryNumber: string;
  suratJalan: string;
  shipDate: string;
  status: string;
  notes?: string | null;
  poNumber: string;
  supplier?: { id: string; name: string };
  createdBy?: { id: string; name: string };
  details: Array<{
    id: string;
    qty: number;
    item?: { id: string; code: string; name: string; unit?: string | null };
  }>;
};

type ReceivingRecord = {
  id: string;
  receivingNumber: string;
  receivedAt: string;
  status: string;
  notes?: string | null;
  poNumber: string;
  warehouse?: { id: string; name: string };
  receivedBy?: { id: string; name: string };
  delivery?: {
    id: string;
    deliveryNumber: string;
    suratJalan: string;
    shipDate: string;
    supplier?: { id: string; name: string };
  };
  details: Array<{
    id: string;
    qtyOrdered: number;
    qtyDelivered: number;
    qtyReceived: number;
    item?: { id: string; code: string; name: string; unit?: string | null };
  }>;
};

type LinkedPORecord = {
  id: string;
  poNumber: string;
  status: string;
  poDate: string;
  supplier: string;
  approvedL1?: { approvedAt: string; approver?: string } | null;
  approvedL2?: { approvedAt: string; approver?: string; hash?: string } | null;
  supplierAccepted?: { acceptedAt: string; name?: string } | null;
  totalPoQty: number;
  totalDeliveredQty: number;
  totalReceivedQty: number;
  isDeliveredAll: boolean;
  isDeliveredPartial: boolean;
  isReceivedAll: boolean;
  isReceivedPartial: boolean;
};

type PRDetail = {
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
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  requestedBy: { id: string; name: string; username: string; email: string | null };
  approvedBy?: { id: string; name: string; username: string } | null;
  rejectedBy?: { id: string; name: string; username: string } | null;
  supplier?: { id: string; name: string; code: string } | null;
  canViewPrice?: boolean;
  deliveries?: DeliveryRecord[];
  receivings?: ReceivingRecord[];
  linkedPOs?: LinkedPORecord[];
  details: Array<{
    id: string;
    itemId: string | null;
    customItemName: string | null;
    specifications: string | null;
    qty: number;
    unit: string | null;
    estimatedPrice: number | null;
    notes: string | null;
    status: "PENDING" | "ORDERED" | "PARTIAL_RECEIVED" | "RECEIVED" | "CANCELLED";
    orderedQty: number;
    totalOrdered?: number;
    totalReceived?: number;
    totalDelivered?: number;
    outstandingQty?: number;
    item?: { id: string; code: string; name: string; unit: string | null } | null;
    poDetails?: Array<{
      id: string;
      qty: number;
      receivedQty: number;
      deliveredQty: number;
      purchaseOrder: {
        id: string;
        poNumber: string;
        status: string;
        poDate: string;
        supplier: { id: string; name: string };
        approvedAt?: string | null;
        approvedBy?: { id: string; name: string; username: string } | null;
        approvedL2At?: string | null;
        approvedL2By?: { id: string; name: string; username: string } | null;
        verificationHash?: string | null;
        supplierAcceptedAt?: string | null;
        supplierAcceptedByName?: string | null;
      };
      deliveryDetails?: Array<{
        id: string;
        qty: number;
        delivery: {
          id: string;
          deliveryNumber: string;
          suratJalan: string;
          shipDate: string;
          status: string;
        };
      }>;
    }>;
  }>;
};

const STATUS_CONFIG: Record<
  string,
  { label: string; badgeColor: "gray" | "blue" | "green" | "red" | "yellow" | "purple" }
> = {
  DRAFT: { label: "Draft", badgeColor: "gray" },
  PENDING_APPROVAL: { label: "Pending Approval", badgeColor: "yellow" },
  APPROVED: { label: "Approved (Ready for PO)", badgeColor: "blue" },
  PARTIAL_PO: { label: "Partially Ordered", badgeColor: "blue" },
  ORDERED: { label: "Ordered (Awaiting Goods)", badgeColor: "purple" },
  PARTIAL_RECEIVED: { label: "Partially Received", badgeColor: "yellow" },
  COMPLETED: { label: "Completed (Received)", badgeColor: "green" },
  CONVERTED: { label: "Converted to PO", badgeColor: "purple" },
  REJECTED: { label: "Rejected", badgeColor: "red" },
  CANCELLED: { label: "Cancelled", badgeColor: "gray" },
};

export default function PurchaseRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [pr, setPr] = useState<PRDetail | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedDetailIds, setSelectedDetailIds] = useState<string[]>([]);

  // Approve/Reject drawer & mobile UI state
  const [showApproveDrawer, setShowApproveDrawer] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<"SIMPLE" | "ITEMS" | "ADVANCED">("SIMPLE");
  const [mobileItemSearch, setMobileItemSearch] = useState("");
  const [itemFilter, setItemFilter] = useState<"ALL" | "OUTSTANDING">("ALL");
  const showAdvancedMobile = mobileViewMode === "ADVANCED";

  async function loadData() {
    setLoading(true);
    try {
      const [prRes, userRes] = await Promise.all([
        fetch(`/api/purchase-requests/${id}`),
        fetch("/api/user/profile").catch(() => null),
      ]);

      if (prRes.ok) {
        const data = await prRes.json();
        setPr(data);
      } else {
        const errData = await prRes.json();
        setError(errData.error || "Failed to load Purchase Request");
      }

      if (userRes && userRes.ok) {
        const u = await userRes.json();
        setCurrentUser(u);
      }
    } catch (e: any) {
      setError(e.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [id]);

  async function handleApproval(decision: "APPROVE" | "REJECT") {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/purchase-requests/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: decision === "REJECT" ? rejectReason : undefined,
          notes: decision === "APPROVE" ? approvalNote : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to process approval");
        return;
      }

      setShowApproveDrawer(false);
      setApprovalNote("");
      setShowRejectModal(false);
      setRejectReason("");
      loadData();
    } catch (e: any) {
      setError(e.message || "Network error occurred");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSubmitDraft() {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/purchase-requests/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SUBMIT" }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit Purchase Request");
        return;
      }

      await loadData();
    } catch (e: any) {
      setError(e.message || "Network error occurred");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeletePR() {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/purchase-requests/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete PR");
        setShowDeleteDialog(false);
        return;
      }
      setShowDeleteDialog(false);
      router.push("/purchasing/purchase-requests");
    } catch (e: any) {
      setError(e.message || "An error occurred while deleting the PR");
      setShowDeleteDialog(false);
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-28 gap-3 text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
        <span className="text-sm">Loading Purchase Request details...</span>
      </div>
    );
  }

  if (!pr) {
    return (
      <div className="text-center py-20 space-y-3">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800">Purchase Request Not Found</h2>
        <p className="text-xs text-slate-500">{error || "This PR may have been deleted."}</p>
        <Link href="/purchasing/purchase-requests">
          <Button variant="secondary" className="mt-2 text-xs !py-1.5 !px-3">
            Back to PR List
          </Button>
        </Link>
      </div>
    );
  }

  const cfg = STATUS_CONFIG[pr.status] || { label: pr.status, badgeColor: "gray" };
  const isUrgent = pr.urgency === "URGENT";

  const isApproverUser =
    currentUser?.role === "DEPT_APPROVER" &&
    Array.isArray(currentUser?.departments) &&
    currentUser.departments.includes(pr.department);

  const isPurchasingUser = currentUser?.role === "PURCHASING";
  const isOwner = currentUser?.id === pr.requestedBy.id;
  const canEditPr =
    ["DRAFT", "PENDING_APPROVAL"].includes(pr.status) && (isPurchasingUser || isOwner);
  const hasLinkedPo =
    (pr.linkedPOs && pr.linkedPOs.length > 0) ||
    pr.details.some((d) => d.poDetails && d.poDetails.length > 0);
  const canDeletePr =
    ["DRAFT", "PENDING_APPROVAL", "REJECTED", "CANCELLED"].includes(pr.status) &&
    !hasLinkedPo &&
    (isPurchasingUser || isOwner);

  const pendingDetails = pr.details.filter(
    (d) => d.status === "PENDING" && !(d.poDetails && d.poDetails.length > 0)
  );

  function toggleDetail(detailId: string) {
    setSelectedDetailIds((prev) =>
      prev.includes(detailId) ? prev.filter((id) => id !== detailId) : [...prev, detailId]
    );
  }

  function toggleSelectAllPending() {
    if (selectedDetailIds.length === pendingDetails.length) {
      setSelectedDetailIds([]);
    } else {
      setSelectedDetailIds(pendingDetails.map((d) => d.id));
    }
  }

  const linkedOrders: LinkedPORecord[] = pr.linkedPOs || [];

  const canSeePrice = pr.canViewPrice ?? (currentUser?.role === "PURCHASING");
  const totalQtyRequested = pr.details.reduce((sum, d) => sum + d.qty, 0);
  const totalQtyOrdered = pr.details.reduce((sum, d) => sum + (d.totalOrdered ?? 0), 0);
  const totalQtyReceived = pr.details.reduce((sum, d) => sum + (d.totalReceived ?? 0), 0);
  const totalQtyDelivered = pr.details.reduce((sum, d) => sum + (d.totalDelivered ?? 0), 0);
  const totalQtyOutstanding = Math.max(0, totalQtyRequested - totalQtyReceived);
  const percentOrdered = totalQtyRequested > 0 ? Math.round((totalQtyOrdered / totalQtyRequested) * 100) : 0;
  const percentReceived = totalQtyRequested > 0 ? Math.round((totalQtyReceived / totalQtyRequested) * 100) : 0;
  const outstandingDetails = pr.details.filter((d) => (d.outstandingQty ?? 0) > 0);

  const deliveries = pr.deliveries || [];
  const receivings = pr.receivings || [];

  // Status Approval L1 & L2 di semua PO yang terbit
  const hasLinkedOrders = linkedOrders.length > 0;
  const allPoL1Approved = hasLinkedOrders && linkedOrders.every((p) => Boolean(p.approvedL1));
  const anyPoL1Approved = hasLinkedOrders && linkedOrders.some((p) => Boolean(p.approvedL1));
  const allPoL2Approved = hasLinkedOrders && linkedOrders.every((p) => Boolean(p.approvedL2));
  const anyPoL2Approved = hasLinkedOrders && linkedOrders.some((p) => Boolean(p.approvedL2));

  // Nama-nama approver L1 dan L2
  const l1ApproverNames = Array.from(
    new Set(linkedOrders.map((p) => p.approvedL1?.approver).filter(Boolean))
  ).join(", ");
  const l2ApproverNames = Array.from(
    new Set(linkedOrders.map((p) => p.approvedL2?.approver).filter(Boolean))
  ).join(", ");

  // Definisi 7 Tahap Siklus Lengkap (Lifecycle Stepper)
  const lifecycleSteps = [
    {
      stepNumber: 1,
      title: "PR Created",
      icon: FileText,
      status:
        pr.status === "DRAFT"
          ? "CURRENT"
          : pr.status === "CANCELLED"
          ? "REJECTED"
          : "COMPLETED",
      badgeText:
        pr.status === "DRAFT"
          ? "Draft"
          : pr.status === "CANCELLED"
          ? "Cancelled"
          : "Submitted",
      badgeColor:
        pr.status === "DRAFT"
          ? ("amber" as const)
          : pr.status === "CANCELLED"
          ? ("slate" as const)
          : ("emerald" as const),
      timestamp: pr.requestDate,
      summary:
        pr.status === "DRAFT"
          ? `Saved as Draft by ${pr.requestedBy.name}`
          : `Submitted by ${pr.requestedBy.name}`,
      detail: `Department: ${pr.department} • Total ${pr.details.length} items (${totalQtyRequested} units)`,
    },
    {
      stepNumber: 2,
      title: "Dept Approval",
      icon: UserCheck,
      status:
        pr.status === "DRAFT" || pr.status === "CANCELLED"
          ? "UPCOMING"
          : pr.status === "REJECTED"
          ? "REJECTED"
          : pr.status === "PENDING_APPROVAL"
          ? "CURRENT"
          : "COMPLETED",
      badgeText:
        pr.status === "DRAFT"
          ? "Not Submitted"
          : pr.status === "CANCELLED"
          ? "Cancelled"
          : pr.status === "REJECTED"
          ? "Rejected"
          : pr.status === "PENDING_APPROVAL"
          ? "Pending Approval"
          : "Approved",
      badgeColor:
        pr.status === "DRAFT" || pr.status === "CANCELLED"
          ? ("slate" as const)
          : pr.status === "REJECTED"
          ? ("rose" as const)
          : pr.status === "PENDING_APPROVAL"
          ? ("amber" as const)
          : ("emerald" as const),
      timestamp:
        pr.status === "DRAFT" || pr.status === "CANCELLED"
          ? null
          : pr.rejectedAt || pr.approvedAt || null,
      summary:
        pr.status === "DRAFT"
          ? "PR is still a Draft"
          : pr.status === "CANCELLED"
          ? "PR has been cancelled"
          : pr.status === "REJECTED"
          ? `Rejected by ${pr.rejectedBy?.name || "Approver"}`
          : pr.status === "PENDING_APPROVAL"
          ? `Awaiting ${pr.department} SPV / Manager`
          : `Approved by ${pr.approvedBy?.name || "Department Supervisor"}`,
      detail:
        pr.status === "DRAFT"
          ? "Submit the PR first to queue it for SPV / Department Manager approval"
          : pr.status === "CANCELLED"
          ? "Not forwarded for approval"
          : pr.status === "REJECTED" && pr.rejectReason
          ? `Reason: "${pr.rejectReason}"`
          : pr.status === "PENDING_APPROVAL"
          ? "Internal department approval is required before Purchasing can issue a PO"
          : "Fully approved & ready for Purchasing to issue a PO",
    },
    {
      stepNumber: 3,
      title: "PO Issuance",
      icon: ShoppingBag,
      status:
        !hasLinkedOrders
          ? ["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(pr.status)
            ? "UPCOMING"
            : "CURRENT"
          : totalQtyOrdered >= totalQtyRequested
          ? "COMPLETED"
          : "PARTIAL",
      badgeText:
        !hasLinkedOrders
          ? "No PO Yet"
          : totalQtyOrdered >= totalQtyRequested
          ? "PO Complete (100%)"
          : `Partial PO (${percentOrdered}%)`,
      badgeColor:
        !hasLinkedOrders
          ? ("slate" as const)
          : totalQtyOrdered >= totalQtyRequested
          ? ("emerald" as const)
          : ("blue" as const),
      timestamp: linkedOrders[0]?.poDate || null,
      summary:
        !hasLinkedOrders
          ? "Awaiting Purchasing to issue PO"
          : totalQtyOrdered >= totalQtyRequested
          ? `All requested items (${totalQtyOrdered} units) ordered via PO`
          : `Partial order: ${totalQtyOrdered} of ${totalQtyRequested} units ordered via PO`,
      detail:
        hasLinkedOrders
          ? `Issued PO(s): ${linkedOrders.map((p) => p.poNumber).join(", ")}`
          : "Purchasing assigns supplier & order quantities",
    },
    {
      stepNumber: 4,
      title: "PO Approval L1",
      icon: CheckSquare,
      status:
        !hasLinkedOrders
          ? "UPCOMING"
          : allPoL1Approved
          ? "COMPLETED"
          : anyPoL1Approved
          ? "PARTIAL"
          : "CURRENT",
      badgeText:
        !hasLinkedOrders
          ? "Awaiting PO"
          : allPoL1Approved
          ? "L1 Approved"
          : anyPoL1Approved
          ? "Partial L1"
          : "Pending L1",
      badgeColor:
        !hasLinkedOrders
          ? ("slate" as const)
          : allPoL1Approved
          ? ("emerald" as const)
          : anyPoL1Approved
          ? ("blue" as const)
          : ("amber" as const),
      timestamp: linkedOrders.find((p) => p.approvedL1)?.approvedL1?.approvedAt || null,
      summary:
        !hasLinkedOrders
          ? "Next stage after PO issuance"
          : allPoL1Approved
          ? `Approved by Purchasing Manager (${l1ApproverNames || "Manager"})`
          : anyPoL1Approved
          ? "Some POs have been approved by Purchasing Manager"
          : "Awaiting Purchasing Manager signature (L1)",
      detail:
        allPoL1Approved
          ? "Technical specs & pricing verified by Purchasing Manager"
          : "Purchasing Manager verifies pricing & vendor",
    },
    {
      stepNumber: 5,
      title: "PO Approval L2",
      icon: Award,
      status:
        !allPoL1Approved
          ? "UPCOMING"
          : allPoL2Approved
          ? "COMPLETED"
          : anyPoL2Approved
          ? "PARTIAL"
          : "CURRENT",
      badgeText:
        !allPoL1Approved
          ? "Awaiting L1"
          : allPoL2Approved
          ? "L2 Approved (Presdir)"
          : anyPoL2Approved
          ? "Partial L2"
          : "Pending L2",
      badgeColor:
        !allPoL1Approved
          ? ("slate" as const)
          : allPoL2Approved
          ? ("emerald" as const)
          : anyPoL2Approved
          ? ("blue" as const)
          : ("amber" as const),
      timestamp: linkedOrders.find((p) => p.approvedL2)?.approvedL2?.approvedAt || null,
      summary:
        !allPoL1Approved
          ? "Awaiting L1 Manager approval first"
          : allPoL2Approved
          ? `Approved by President Director (${l2ApproverNames || "Presdir"})`
          : anyPoL2Approved
          ? "Some POs have been approved by President Director"
          : "Awaiting President Director signature (L2)",
      detail:
        allPoL2Approved
          ? "President Director digital signature verified & SHA-256 security hash issued"
          : "Final executive approval before sending to supplier",
    },
    {
      stepNumber: 6,
      title: "Vendor Delivery",
      icon: Truck,
      status:
        totalQtyDelivered === 0
          ? allPoL2Approved
            ? "CURRENT"
            : "UPCOMING"
          : totalQtyDelivered >= totalQtyOrdered && totalQtyOrdered > 0
          ? "COMPLETED"
          : "PARTIAL",
      badgeText:
        totalQtyDelivered === 0
          ? "Not Shipped"
          : totalQtyDelivered >= totalQtyOrdered && totalQtyOrdered > 0
          ? "Fully Shipped"
          : `Partially Shipped (${totalQtyDelivered}/${totalQtyOrdered})`,
      badgeColor:
        totalQtyDelivered === 0
          ? ("slate" as const)
          : totalQtyDelivered >= totalQtyOrdered && totalQtyOrdered > 0
          ? ("emerald" as const)
          : ("amber" as const),
      timestamp: deliveries[0]?.shipDate || null,
      summary:
        totalQtyDelivered === 0
          ? "Awaiting supplier delivery note & shipment"
          : totalQtyDelivered >= totalQtyOrdered && totalQtyOrdered > 0
          ? `All items (${totalQtyDelivered} units) shipped by supplier`
          : `Partial shipment: ${totalQtyDelivered} of ${totalQtyOrdered} units shipped by supplier`,
      detail:
        deliveries.length > 0
          ? `Delivery Note(s): ${deliveries.map((d) => d.suratJalan).join(", ")} (${deliveries.length} shipments)`
          : "Supplier is processing order and preparing shipment",
    },
    {
      stepNumber: 7,
      title: "Warehouse Receipt",
      icon: PackageCheck,
      status:
        totalQtyReceived === 0
          ? totalQtyDelivered > 0
            ? "CURRENT"
            : "UPCOMING"
          : totalQtyReceived >= totalQtyRequested
          ? "COMPLETED"
          : "PARTIAL",
      badgeText:
        totalQtyReceived === 0
          ? "Not Received"
          : totalQtyReceived >= totalQtyRequested
          ? "Fully Received (Completed)"
          : `Partially Received (${totalQtyReceived}/${totalQtyRequested})`,
      badgeColor:
        totalQtyReceived === 0
          ? ("slate" as const)
          : totalQtyReceived >= totalQtyRequested
          ? ("emerald" as const)
          : ("amber" as const),
      timestamp: receivings[0]?.receivedAt || null,
      summary:
        totalQtyReceived === 0
          ? "Awaiting physical arrival & Warehouse inspection"
          : totalQtyReceived >= totalQtyRequested
          ? `All items (${totalQtyReceived} units) received in full at warehouse • PR COMPLETED`
          : `Partially received: ${totalQtyReceived} of ${totalQtyRequested} units entered warehouse (${totalQtyOutstanding} units remaining)`,
      detail:
        receivings.length > 0
          ? `GRN: ${receivings.map((r) => r.receivingNumber).join(", ")} • Received by Warehouse team`
          : "Warehouse team will scan barcode & verify physical goods",
    },
  ];

  const hasPartialOutstanding =
    outstandingDetails.length > 0 && outstandingDetails.length < pr.details.length;
  const visibleDetails =
    itemFilter === "OUTSTANDING" && hasPartialOutstanding ? outstandingDetails : pr.details;

  const showMobileStickyApproval = pr.status === "PENDING_APPROVAL" && isApproverUser;

  const mobileFilteredItems = pr.details.filter((it) => {
    const q = mobileItemSearch.trim().toLowerCase();
    if (!q) return true;
    const isCustom = !it.itemId;
    const itemName = (isCustom ? it.customItemName : it.item?.name) || "";
    const itemCode = (isCustom ? "Custom Item" : it.item?.code) || "";
    const spec = it.specifications || "";
    const notes = it.notes || "";
    return (
      itemName.toLowerCase().includes(q) ||
      itemCode.toLowerCase().includes(q) ||
      spec.toLowerCase().includes(q) ||
      notes.toLowerCase().includes(q)
    );
  });

  return (
    <div className={`w-full space-y-5 md:space-y-6 ${showMobileStickyApproval ? "pb-28 md:pb-12" : "pb-12"}`}>
      {/* Mobile Header & Screen 4 Items Sub-View (< md) */}
      {mobileViewMode === "ITEMS" ? (
        <div className="md:hidden space-y-4">
          <div className="flex items-center gap-2 -mx-1">
            <button
              type="button"
              onClick={() => setMobileViewMode("SIMPLE")}
              aria-label="Back to PR Details"
              className="min-h-10 min-w-10 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition inline-flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-foreground">
              Item Breakdown ({pr.details.length})
            </h1>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              placeholder="Search item name or code..."
              value={mobileItemSearch}
              onChange={(e) => setMobileItemSearch(e.target.value)}
              className="w-full min-h-10 pl-10 pr-3 py-2 text-xs bg-card text-foreground border border-border rounded-xl focus:outline-none focus:border-primary"
            />
          </div>

          {mobileFilteredItems.length === 0 ? (
            <div className="rounded-2xl bg-card border border-border p-8 text-center text-xs text-muted-foreground">
              No items match &ldquo;{mobileItemSearch}&rdquo;.
            </div>
          ) : (
            <div className="space-y-2.5">
              {mobileFilteredItems.map((it, idx) => {
                const isCustom = !it.itemId;
                const itemName = isCustom ? it.customItemName : it.item?.name;
                const itemCode = isCustom ? "Custom Item" : it.item?.code;
                const unitLabel = it.unit || it.item?.unit || "Pcs";

                return (
                  <div
                    key={it.id}
                    className="rounded-2xl bg-card text-card-foreground border border-border p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="size-7 rounded-full bg-muted border border-border text-[11px] font-bold text-muted-foreground flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-foreground leading-snug break-words">
                          {itemName}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">{itemCode}</p>
                        {it.specifications && (
                          <p className="text-[11px] text-muted-foreground pt-0.5 break-words">
                            Spec: {it.specifications}
                          </p>
                        )}
                        {it.notes && (
                          <p className="text-[11px] text-muted-foreground italic break-words">
                            {it.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="text-sm font-bold text-foreground whitespace-nowrap">
                        {it.qty}{" "}
                        <span className="text-xs font-medium text-muted-foreground">
                          {unitLabel}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <div className="md:hidden space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link href="/purchasing/purchase-requests">
              <button
                type="button"
                aria-label="Back"
                className="min-h-10 min-w-10 -ml-2 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition inline-flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            </Link>
            <span className="text-base font-bold text-foreground">PR Details</span>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="More options"
                  className="min-h-10 min-w-10 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition inline-flex items-center justify-center cursor-pointer"
                />
              }
            >
              <MoreHorizontal className="w-5 h-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {pr.status === "DRAFT" && (isOwner || isPurchasingUser) && (
                <DropdownMenuItem onClick={handleSubmitDraft}>
                  <Send className="w-4 h-4" />
                  Submit PR
                </DropdownMenuItem>
              )}
              {canEditPr && (
                <DropdownMenuItem
                  onClick={() => router.push(`/purchasing/purchase-requests/${pr.id}/edit`)}
                >
                  <Edit className="w-4 h-4" />
                  Edit PR
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Print PR
              </DropdownMenuItem>
              {canDeletePr && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="w-4 h-4" />
                  {pr.status === "DRAFT" ? "Delete Draft" : "Delete PR"}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="space-y-1.5">
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              pr.status === "PENDING_APPROVAL"
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                : pr.status === "APPROVED" || pr.status === "COMPLETED"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                : pr.status === "REJECTED"
                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                : "bg-muted text-muted-foreground border border-border"
            }`}
          >
            {cfg.label}
          </span>
          <h1 className="text-xl font-bold font-mono text-foreground tracking-tight break-all">
            {pr.prNumber}
          </h1>
          <p className="text-xs text-muted-foreground">
            Submitted:{" "}
            {new Date(pr.requestDate).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>

        {showAdvancedMobile && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs">
            <span className="font-semibold text-foreground">Full Details Mode</span>
            <button
              type="button"
              onClick={() => setMobileViewMode("SIMPLE")}
              className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Back to Summary
            </button>
          </div>
        )}
      </div>
      )}

      {/* Desktop Header Bar (>= md) */}
      <div className="hidden md:flex sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/purchasing/purchase-requests">
            <button
              type="button"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold font-mono text-slate-900 tracking-tight break-all">
                {pr.prNumber}
              </h1>
              <Badge color={cfg.badgeColor}>{cfg.label}</Badge>
              {isUrgent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">
                  <AlertTriangle className="w-3 h-3" />
                  URGENT
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Submitted on{" "}
              {new Date(pr.requestDate).toLocaleDateString("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pr.status === "PENDING_APPROVAL" && !isApproverUser && (
            <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200/90 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              Awaiting {pr.department} Supervisor Approval
            </span>
          )}

          {pr.status === "PENDING_APPROVAL" && isApproverUser && (
            <>
              <Button
                variant="danger"
                disabled={actionLoading}
                onClick={() => setShowRejectModal(true)}
                className="gap-1.5 text-xs !py-1.5 !px-3"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </Button>
              <Button
                variant="primary"
                disabled={actionLoading}
                onClick={() => setShowApproveDrawer(true)}
                className="gap-1.5 text-xs !py-1.5 !px-3 !bg-emerald-600 hover:!bg-emerald-700 !border-emerald-600 shadow-sm"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve
              </Button>
            </>
          )}

          {pr.status === "DRAFT" && (isOwner || isPurchasingUser) && (
            <Button
              variant="primary"
              disabled={actionLoading}
              onClick={handleSubmitDraft}
              className="gap-1.5 text-xs !py-1.5 !px-3 shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              Submit PR
            </Button>
          )}

          {canEditPr && (
            <Link href={`/purchasing/purchase-requests/${pr.id}/edit`}>
              <Button variant="secondary" className="gap-1.5 text-xs !py-1.5 !px-3">
                <Edit className="w-3.5 h-3.5" />
                Edit PR
              </Button>
            </Link>
          )}

          {canDeletePr && (
            <Button
              variant="danger"
              disabled={actionLoading}
              onClick={() => setShowDeleteDialog(true)}
              className="gap-1.5 text-xs !py-1.5 !px-3"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {pr.status === "DRAFT" ? "Delete Draft" : "Delete PR"}
            </Button>
          )}

          <Button
            variant="secondary"
            onClick={() => window.print()}
            className="gap-1.5 text-xs !py-1.5 !px-3"
          >
            <Printer className="w-3.5 h-3.5" />
            Print PR
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Approval Status & Workflow Banner (Desktop) */}
      {pr.status === "PENDING_APPROVAL" && (
        <div className="hidden md:block">
        <Card bodyClassName="!p-5 border-amber-200 bg-amber-50/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  Pending Internal Department Approval
                </h3>
                <p className="text-xs text-amber-800/80 dark:text-amber-200/85 mt-0.5">
                  This request requires approval from the{" "}
                  <strong>{pr.department}</strong> Supervisor / Manager before Purchasing can proceed.
                </p>
                {currentUser?.role === "DEPT_APPROVER" && !isApproverUser && (
                  <p className="text-[11px] text-amber-900 bg-amber-100/80 px-2 py-1 rounded border border-amber-200 mt-2">
                    Your account is authorized for: {currentUser.departments?.join(", ") || "—"}. This PR&apos;s department ({pr.department}) is outside your scope.
                  </p>
                )}
              </div>
            </div>

            {isApproverUser && (
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <Button
                  variant="danger"
                  disabled={actionLoading}
                  onClick={() => setShowRejectModal(true)}
                  className="gap-1.5 text-xs !py-1.5 !px-3"
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </Button>
                <Button
                  variant="primary"
                  disabled={actionLoading}
                  onClick={() => setShowApproveDrawer(true)}
                  className="gap-1.5 text-xs !py-1.5 !px-3 !bg-emerald-600 hover:!bg-emerald-700 !border-emerald-600 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve
                </Button>
              </div>
            )}
          </div>
        </Card>
        </div>
      )}

      {/* Screen 3 — Mobile Clean Metadata Card & 3 Drill-Down Rows (< md) */}
      {mobileViewMode === "SIMPLE" && (
      <div className="md:hidden space-y-4">
        {currentUser?.role === "DEPT_APPROVER" && !isApproverUser && pr.status === "PENDING_APPROVAL" && (
          <div className="p-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
            This PR&apos;s department ({pr.department}) is outside your scope (
            {currentUser.departments?.join(", ") || "-"}).
          </div>
        )}

        {/* Single Compact Metadata Card */}
        <div className="rounded-2xl bg-card text-card-foreground border border-border p-4 space-y-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Building className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-muted-foreground">Department</p>
              <p className="text-sm font-bold text-foreground mt-0.5">{pr.department}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <User className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-muted-foreground">Requester</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">{pr.requestedBy.name}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-muted-foreground">Purpose</p>
              <p className="text-sm text-foreground mt-0.5 leading-snug break-words">
                {pr.purposeNotes || "-"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div
              className={`rounded-xl border p-2.5 flex items-center gap-2 ${
                isUrgent
                  ? "border-rose-500/30 bg-rose-500/10"
                  : "border-border bg-muted/40"
              }`}
            >
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  isUrgent ? "text-rose-500" : "text-muted-foreground"
                }`}
              />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Priority</p>
                <p
                  className={`text-xs font-bold mt-0.5 ${
                    isUrgent ? "text-rose-500 dark:text-rose-400" : "text-foreground"
                  }`}
                >
                  {isUrgent ? "Urgent" : "Normal"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-2.5 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Required Date</p>
                <p className="text-xs font-bold text-foreground mt-0.5 truncate">
                  {pr.requiredDate
                    ? new Date(pr.requiredDate).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "-"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 3-Row Drill-Down Navigation Card (Rincian Barang / Riwayat Pengajuan / Dokumen Pendukung) */}
        <div className="rounded-2xl bg-card text-card-foreground border border-border divide-y divide-border overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileViewMode("ITEMS")}
            className="w-full min-h-13 px-4 py-3.5 hover:bg-muted/40 text-left flex items-center justify-between gap-3 transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-3 text-sm font-semibold text-foreground">
              <Package className="w-4 h-4 text-muted-foreground shrink-0" />
              <span>Item Breakdown ({pr.details.length})</span>
            </span>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileViewMode("ADVANCED")}
            className="w-full min-h-13 px-4 py-3.5 hover:bg-muted/40 text-left flex items-center justify-between gap-3 transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-3 text-sm font-semibold text-foreground">
              <History className="w-4 h-4 text-muted-foreground shrink-0" />
              <span>Request Timeline</span>
            </span>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>

          {pr.attachmentUrl ? (
            <a
              href={pr.attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full min-h-13 px-4 py-3.5 hover:bg-muted/40 text-left flex items-center justify-between gap-3 transition"
            >
              <span className="inline-flex items-center gap-3 text-sm font-semibold text-foreground">
                <Paperclip className="w-4 h-4 text-muted-foreground shrink-0" />
                <span>Supporting Documents (1)</span>
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </a>
          ) : (
            <div className="w-full min-h-13 px-4 py-3.5 flex items-center justify-between gap-3 opacity-60">
              <span className="inline-flex items-center gap-3 text-sm font-semibold text-foreground">
                <Paperclip className="w-4 h-4 text-muted-foreground shrink-0" />
                <span>Supporting Documents (0)</span>
              </span>
              <span className="text-xs text-muted-foreground">None</span>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Visual Lifecycle Stepper: Progress PR Dari Awal Sampai Selesai (Desktop & Mobile Advanced) */}
      <div className={showAdvancedMobile ? "block" : "hidden md:block"}>
      <Card bodyClassName="!p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3 gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <span>PR Procurement Lifecycle &amp; Progress</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track process stages from PR submission, L1/L2 PO approval, vendor delivery, to warehouse receipt
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
              Status: {cfg.label}
            </span>
          </div>
        </div>

        {/* Desktop Stepper Grid (>= md) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3 pt-1">
          {lifecycleSteps.map((s, idx) => {
            const Icon = s.icon;
            const isCompleted = s.status === "COMPLETED";
            const isCurrent = s.status === "CURRENT";
            const isPartial = s.status === "PARTIAL";
            const isRejected = s.status === "REJECTED";

            return (
              <div
                key={s.stepNumber}
                className={`relative p-3 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                  isCompleted
                    ? "border-emerald-200 bg-emerald-50/40"
                    : isCurrent
                    ? "border-amber-300 bg-amber-50/50 shadow-xs ring-1 ring-amber-200 dark:ring-amber-500/35"
                    : isPartial
                    ? "border-blue-200 bg-blue-50/40"
                    : isRejected
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200 bg-slate-50/60 opacity-80"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                        isCompleted
                          ? "bg-emerald-600 text-white"
                          : isCurrent
                          ? "bg-amber-500 text-white animate-pulse"
                          : isPartial
                          ? "bg-blue-600 text-white"
                          : isRejected
                          ? "bg-rose-600 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="w-4 h-4 stroke-[3]" />
                      ) : isRejected ? (
                        <XCircle className="w-4 h-4" />
                      ) : (
                        s.stepNumber
                      )}
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        isCompleted
                          ? "bg-emerald-100 text-emerald-800"
                          : isCurrent
                          ? "bg-amber-100 text-amber-800"
                          : isPartial
                          ? "bg-blue-100 text-blue-800"
                          : isRejected
                          ? "bg-rose-100 text-rose-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {s.badgeText}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{s.title}</span>
                  </h3>

                  <p className="text-[11px] text-slate-600 mt-1 line-clamp-2" title={s.summary}>
                    {s.summary}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/60 text-[10px] text-slate-400">
                  {s.timestamp ? (
                    <span>
                      {new Date(s.timestamp).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  ) : (
                    <span>—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      </div>

      {/* Ringkasan Progres Pemenuhan Kebutuhan (Desktop & Mobile Advanced) */}
      <div className={showAdvancedMobile ? "grid grid-cols-2 sm:grid-cols-4 gap-3" : "hidden md:grid grid-cols-2 sm:grid-cols-4 gap-3"}>
        <div className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Total Requested</span>
            <Boxes className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-slate-800">{totalQtyRequested}</span>
            <span className="text-[11px] text-slate-400">units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {pr.details.length} item types
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/30 shadow-xs">
          <div className="flex items-center justify-between text-blue-700 text-xs">
            <span>Ordered (PO)</span>
            <ShoppingBag className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-blue-900">{totalQtyOrdered}</span>
            <span className="text-[11px] text-blue-600">units</span>
          </div>
          <div className="text-[11px] text-blue-600 font-medium mt-1">
            {percentOrdered}% ({totalQtyOrdered >= totalQtyRequested ? "Complete" : "Partial"})
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/30 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700 text-xs">
            <span>Warehouse Received</span>
            <PackageCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-emerald-900">{totalQtyReceived}</span>
            <span className="text-[11px] text-emerald-600">units</span>
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            {percentReceived}% ({totalQtyReceived >= totalQtyRequested ? "Complete" : "Partial"})
          </div>
        </div>

        <div
          className={`p-3.5 rounded-xl border shadow-xs ${
            totalQtyOutstanding > 0
              ? "border-amber-300 bg-amber-50/40"
              : "border-slate-200 bg-slate-50/50"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className={totalQtyOutstanding > 0 ? "text-amber-800 font-medium" : "text-slate-500"}>
              Remaining (Short)
            </span>
            <Clock
              className={`w-4 h-4 ${
                totalQtyOutstanding > 0 ? "text-amber-600" : "text-slate-400"
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className={`text-xl font-bold ${
                totalQtyOutstanding > 0 ? "text-amber-900" : "text-slate-700"
              }`}
            >
              {totalQtyOutstanding}
            </span>
            <span className="text-[11px] text-slate-500">units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {totalQtyOutstanding === 0 ? "Fulfillment complete" : `${outstandingDetails.length} items incomplete`}
          </div>
        </div>
      </div>

      {/* Linked POs Info (Desktop & Mobile Advanced) */}
      {linkedOrders.length > 0 && (
        <div className={showAdvancedMobile ? "block" : "hidden md:block"}>
        <Card bodyClassName="!p-4 space-y-3">
          <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Issued Purchase Orders</h2>
            <span className="text-xs text-slate-500">
              {totalQtyOrdered >= totalQtyRequested ? "All items have been ordered via PO" : "Some items have been ordered via PO"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {linkedOrders.map((po) => (
              <Link
                key={po.id}
                href={`/purchasing/purchase-orders/${po.id}`}
                className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 hover:bg-blue-50 transition flex flex-col justify-between group space-y-2"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono font-bold text-xs text-blue-900 group-hover:underline">
                      {po.poNumber}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Supplier: {po.supplier}</div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-blue-500 shrink-0" />
                </div>

                <div className="pt-2 border-t border-blue-200/60 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500">PO Approval:</span>
                  {po.approvedL2 ? (
                    <span className="font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                      ✓ Presdir L2
                    </span>
                  ) : po.approvedL1 ? (
                    <span className="font-semibold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                      ✓ Manager L1
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                      Draft PO
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </Card>
        </div>
      )}

      {/* Overview Grid (Desktop & Mobile Advanced) */}
      <div className={showAdvancedMobile ? "block" : "hidden md:block"}>
      <Card bodyClassName="!p-5">
        <div className="border-b border-slate-100 pb-3 mb-3">
          <h2 className="text-sm font-bold text-slate-800">Request Information</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 font-medium block">Requesting Department:</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-bold bg-slate-100 text-slate-800 border border-slate-200 mt-1">
              {pr.department}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-medium block">Requested By:</span>
            <span className="font-semibold text-slate-800 mt-1 block">
              {pr.requestedBy.name} (@{pr.requestedBy.username})
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-medium block">Target Required Date:</span>
            <span className="font-semibold text-slate-800 mt-1 block">
              {pr.requiredDate
                ? new Date(pr.requiredDate).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : "—"}
            </span>
          </div>

          <div>
            <span className="text-slate-400 font-medium block">Priority Level:</span>
            <span
              className={`inline-flex items-center gap-1 font-bold mt-1 ${
                isUrgent ? "text-rose-600" : "text-slate-700"
              }`}
            >
              {isUrgent && <AlertTriangle className="w-3.5 h-3.5" />}
              {pr.urgency}
            </span>
          </div>
        </div>

        {(pr.purposeNotes || pr.attachmentUrl) && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {pr.purposeNotes && (
              <div>
                <span className="text-slate-400 font-medium block mb-1">Purpose / Notes:</span>
                <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                  {pr.purposeNotes}
                </p>
              </div>
            )}

            {pr.attachmentUrl && (
              <div>
                <span className="text-slate-400 font-medium block mb-1">Supporting Document / Photo:</span>
                <a
                  href={pr.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-blue-600 hover:underline bg-blue-50/70 p-2.5 rounded-lg border border-blue-100 font-medium break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  Open Attachment Link
                </a>
              </div>
            )}
          </div>
        )}
      </Card>
      </div>

      {/* Item List: Per-Item Tracking Progress (Desktop & Mobile Advanced) */}
      <div className={showAdvancedMobile ? "block" : "hidden md:block"}>
      <Card bodyClassName="!p-0">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-800">Requested Item Progress</h2>
              {outstandingDetails.length > 0 &&
                ["APPROVED", "PARTIAL_PO", "ORDERED", "PARTIAL_RECEIVED"].includes(pr.status) && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                    Short {totalQtyOutstanding} units
                  </span>
                )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Detailed tracking of PO status, L1/L2 approval, supplier delivery notes, and warehouse receipt per item
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {hasPartialOutstanding && (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-muted border border-border text-xs">
                <button
                  type="button"
                  onClick={() => setItemFilter("ALL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    itemFilter === "ALL"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All ({pr.details.length})
                </button>
                <button
                  type="button"
                  onClick={() => setItemFilter("OUTSTANDING")}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    itemFilter === "OUTSTANDING"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Remaining ({outstandingDetails.length})
                </button>
              </div>
            )}
            {!canSeePrice && (
              <div className="text-[11px] text-slate-400 italic">
                * Price column is restricted to the Purchasing team. Department Admins track physical flow &amp; procurement status.
              </div>
            )}
          </div>
        </div>
        {/* Mobile Vertical Item Cards (< md) */}
        <div className="md:hidden divide-y divide-border">
          {visibleDetails.map((it, idx) => {
            const isCustom = !it.itemId;
            const ordered = it.totalOrdered ?? it.orderedQty ?? 0;
            const delivered = it.totalDelivered ?? 0;
            const received = it.totalReceived ?? 0;
            const outstanding = it.outstandingQty ?? Math.max(0, it.qty - received);
            const isOrdered = ordered > 0 || (it.poDetails && it.poDetails.length > 0);
            const itemName = isCustom ? it.customItemName : it.item?.name;
            const unitLabel = it.unit || "Pcs";

            const itemPos = (it.poDetails || []).map((p) => p.purchaseOrder);
            const firstPo = itemPos[0];
            const isPoL2 = itemPos.some((p) => Boolean(p.approvedL2At));
            const isPoL1 = itemPos.some((p) => Boolean(p.approvedAt));

            const sjList: string[] = [];
            (it.poDetails || []).forEach((pod) => {
              (pod.deliveryDetails || []).forEach((dd) => {
                if (dd.delivery?.suratJalan && !sjList.includes(dd.delivery.suratJalan)) {
                  sjList.push(dd.delivery.suratJalan);
                }
              });
            });

            return (
              <div key={it.id} className="p-4 space-y-2.5 bg-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-mono text-muted-foreground">
                        #{idx + 1}
                      </span>
                      {isCustom ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                          <Sparkles className="w-2.5 h-2.5" />
                          Custom
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {it.item?.code}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-foreground leading-snug break-words">
                      {itemName}
                    </p>
                  </div>

                  <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-primary/10 border border-primary/20 text-right">
                    <span className="text-sm font-extrabold text-foreground whitespace-nowrap">
                      {it.qty} {unitLabel}
                    </span>
                  </div>
                </div>

                {(it.specifications || it.notes) && (
                  <div className="rounded-xl bg-muted/40 border border-border p-2.5 space-y-1 text-xs">
                    {it.specifications && (
                      <p className="text-foreground break-words">
                        <span className="text-muted-foreground font-medium">Spec: </span>
                        {it.specifications}
                      </p>
                    )}
                    {it.notes && (
                      <p className="text-muted-foreground italic break-words">
                        Note: {it.notes}
                      </p>
                    )}
                  </div>
                )}

                {isOrdered && (
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {firstPo?.poNumber && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25 font-mono font-semibold">
                          <ShoppingBag className="w-3 h-3" />
                          {firstPo.poNumber}
                        </span>
                      )}
                      {isPoL2 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold">
                          <Award className="w-3 h-3" />
                          Presdir (L2)
                        </span>
                      ) : isPoL1 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25 font-semibold">
                          <CheckSquare className="w-3 h-3" />
                          Manager (L1)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
                          <Clock className="w-3 h-3" />
                          Pending L1
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25 font-medium">
                        PO: {ordered} {unitLabel}
                      </span>
                      {delivered > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
                          Shipped: {delivered}
                        </span>
                      )}
                      {received > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
                          Received: {received}
                          {outstanding > 0 ? ` (Short ${outstanding})` : ""}
                        </span>
                      )}
                    </div>

                    {sjList.length > 0 && (
                      <p className="text-[11px] font-mono text-muted-foreground break-words">
                        DN: {sjList.join(", ")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Item Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-600">
              <tr>
                {(pr.status === "APPROVED" || pr.status === "PARTIAL_PO") && isPurchasingUser && (
                  <th className="px-3 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        pendingDetails.length > 0 &&
                        selectedDetailIds.length === pendingDetails.length
                      }
                      onChange={toggleSelectAllPending}
                      title="Select all pending items"
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-3 py-3 w-10 text-center">#</th>
                <th className="px-3 py-3">Item Name &amp; Part No.</th>
                <th className="px-3 py-3 text-center">Requested Qty</th>
                <th className="px-3 py-3">PO &amp; Approval Status</th>
                <th className="px-3 py-3">Vendor Delivery (Delivery Note)</th>
                <th className="px-3 py-3">Warehouse Receipt</th>
                <th className="px-3 py-3 text-center">Remaining (Short)</th>
                <th className="px-3 py-3">Unit</th>
                {canSeePrice && <th className="px-3 py-3 text-right">Est. Price</th>}
                <th className="px-3 py-3 text-center">Final Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDetails.map((it, idx) => {
                const isCustom = !it.itemId;
                const ordered = it.totalOrdered ?? it.orderedQty ?? 0;
                const delivered = it.totalDelivered ?? 0;
                const received = it.totalReceived ?? 0;
                const outstanding = it.outstandingQty ?? Math.max(0, it.qty - received);
                const isFullyReceived = received >= it.qty && it.qty > 0;
                const isPartialReceived = received > 0 && received < it.qty;
                const isOrdered = ordered > 0 || (it.poDetails && it.poDetails.length > 0);
                const isSelected = selectedDetailIds.includes(it.id);

                // Kumpulkan informasi PO dari item ini
                const itemPos = (it.poDetails || []).map((p) => p.purchaseOrder);
                const firstPo = itemPos[0];
                const isPoL2 = itemPos.some((p) => Boolean(p.approvedL2At));
                const isPoL1 = itemPos.some((p) => Boolean(p.approvedAt));

                // Kumpulkan informasi Surat Jalan dari item ini
                const sjList: string[] = [];
                (it.poDetails || []).forEach((pod) => {
                  (pod.deliveryDetails || []).forEach((dd) => {
                    if (dd.delivery?.suratJalan && !sjList.includes(dd.delivery.suratJalan)) {
                      sjList.push(dd.delivery.suratJalan);
                    }
                  });
                });

                return (
                  <tr
                    key={it.id}
                    className={`transition-colors ${
                      isSelected ? "bg-blue-50/60 font-medium" : "hover:bg-slate-50/50"
                    }`}
                  >
                    {(pr.status === "APPROVED" || pr.status === "PARTIAL_PO") && isPurchasingUser && (
                      <td className="px-3 py-3 text-center">
                        {!isOrdered ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleDetail(it.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        ) : (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </td>
                    )}

                    <td className="px-3 py-3 text-center text-xs text-slate-400 font-mono">
                      {idx + 1}
                    </td>

                    {/* Nama Barang & Spesifikasi */}
                    <td className="px-3 py-3 max-w-[200px]">
                      <div className="flex items-center gap-1.5">
                        {isCustom ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                            <Sparkles className="w-2.5 h-2.5" />
                            Custom
                          </span>
                        ) : (
                          <span className="font-mono text-xs font-bold text-slate-800">
                            {it.item?.code}
                          </span>
                        )}
                        <span className="font-semibold text-slate-800 text-xs truncate">
                          {isCustom ? it.customItemName : it.item?.name}
                        </span>
                      </div>
                      {it.specifications && (
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={it.specifications}>
                          Spec: {it.specifications}
                        </div>
                      )}
                      {it.notes && (
                        <div className="text-[10px] text-slate-400 italic mt-0.5 truncate" title={it.notes}>
                          Note: {it.notes}
                        </div>
                      )}
                    </td>

                    {/* Qty Diminta */}
                    <td className="px-3 py-3 text-center font-bold text-slate-800 text-xs">
                      {it.qty}
                    </td>

                    {/* Status PO & Approval */}
                    <td className="px-3 py-3">
                      {!isOrdered ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          No PO Yet
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1 font-mono text-xs font-semibold text-blue-800">
                            <ShoppingBag className="w-3 h-3 text-blue-600" />
                            <span>{firstPo?.poNumber}</span>
                            <span className="text-slate-500 font-normal">({ordered} {it.unit || "Pcs"})</span>
                          </div>
                          <div>
                            {isPoL2 ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Award className="w-2.5 h-2.5" />
                                Presdir (L2) Approved
                              </span>
                            ) : isPoL1 ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <CheckSquare className="w-2.5 h-2.5" />
                                Manager (L1) Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-2.5 h-2.5" />
                                Pending L1 Approval
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Pengiriman Vendor (Surat Jalan) */}
                    <td className="px-3 py-3">
                      {delivered === 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Not Shipped
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div>
                            {delivered >= it.qty ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <Truck className="w-2.5 h-2.5" />
                                Shipped in Full ({delivered} {it.unit || "Pcs"})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <Truck className="w-2.5 h-2.5" />
                                Partial Shipment ({delivered}/{it.qty})
                              </span>
                            )}
                          </div>
                          {sjList.length > 0 && (
                            <div className="text-[10px] text-slate-500 font-mono">
                              DN: {sjList.join(", ")}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Penerimaan Gudang */}
                    <td className="px-3 py-3">
                      {received === 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Not Received
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <div>
                            {isFullyReceived ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                Received in Full ({received} {it.unit || "Pcs"})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                <Clock className="w-2.5 h-2.5" />
                                Partially Received ({received}/{it.qty})
                              </span>
                            )}
                          </div>
                          {outstanding > 0 && (
                            <div className="text-[10px] text-rose-600 font-semibold">
                              Short: {outstanding} {it.unit || "Pcs"}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Sisa / Kurang */}
                    <td className="px-3 py-3 text-center text-xs">
                      {outstanding === 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          <Check className="w-3 h-3" /> Complete
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                          Short {outstanding}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-slate-600 text-xs">
                      {it.unit || "Pcs"}
                    </td>

                    {/* Estimasi Harga (Hanya Purchasing) */}
                    {canSeePrice && (
                      <td className="px-3 py-3 text-right font-mono text-xs text-slate-700">
                        {it.estimatedPrice
                          ? `Rp ${Number(it.estimatedPrice).toLocaleString("id-ID")}`
                          : "—"}
                      </td>
                    )}

                    {/* Status Akhir */}
                    <td className="px-3 py-3 text-center">
                      {isFullyReceived ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                        </span>
                      ) : isPartialReceived ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          Partial
                        </span>
                      ) : isOrdered ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                          <ShoppingBag className="w-3 h-3" />
                          In PO
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      </div>

      {/* Riwayat Logistik: Pengiriman & Penerimaan Gudang (Desktop & Mobile Advanced) */}
      <div className={showAdvancedMobile ? "block space-y-4" : "hidden md:block space-y-4"}>
        {deliveries.length === 0 && receivings.length === 0 ? (
          <Card bodyClassName="!p-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-muted/40 border border-border text-muted-foreground flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-bold text-foreground">
                  Logistics History: Deliveries &amp; Warehouse Receipts
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  No supplier delivery notes or warehouse receipts recorded for this PR yet.
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Logistics History: Deliveries &amp; Warehouse Receipts
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track vendor shipments and warehouse receiving personnel
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Sisi Kiri: Pengiriman Supplier (Delivery) */}
          <Card bodyClassName="!p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Truck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    Supplier Deliveries (Delivery Notes)
                  </h3>
                  <div className="text-[11px] text-slate-400">Total {deliveries.length} shipments</div>
                </div>
              </div>
            </div>

            {deliveries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-60" />
                <span>No delivery notes or shipment records from the supplier for linked POs yet.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {deliveries.map((del) => (
                  <div
                    key={del.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-slate-900 text-xs">
                          DN: {del.suratJalan}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Delivery No.: <span className="font-mono">{del.deliveryNumber}</span> • PO:{" "}
                          <span className="font-mono text-blue-600">{del.poNumber}</span>
                        </div>
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                        {del.status}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <div>
                        <span className="text-slate-400 block">Shipped Date:</span>
                        <span className="font-medium text-slate-800">
                          {new Date(del.shipDate).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Shipped By:</span>
                        <span className="font-medium text-slate-800 truncate block">
                          {del.supplier?.name || del.createdBy?.name || "Supplier"}
                        </span>
                      </div>
                    </div>

                    {del.details && del.details.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/60">
                        <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider block mb-1">
                          Items in Delivery Note:
                        </span>
                        <div className="space-y-1">
                          {del.details.map((dit) => (
                            <div
                              key={dit.id}
                              className="flex items-center justify-between text-[11px] text-slate-700 bg-white px-2 py-1 rounded border border-slate-100"
                            >
                              <span className="truncate pr-2">
                                {dit.item?.code ? `[${dit.item.code}] ` : ""}
                                {dit.item?.name || "Item"}
                              </span>
                              <span className="font-mono font-bold text-slate-900 shrink-0">
                                {dit.qty} {dit.item?.unit || "Pcs"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Sisi Kanan: Penerimaan Gudang (Warehouse Receiving) */}
          <Card bodyClassName="!p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    Warehouse Receiving
                  </h3>
                  <div className="text-[11px] text-slate-400">Total {receivings.length} receipts</div>
                </div>
              </div>
            </div>

            {receivings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <PackageCheck className="w-8 h-8 text-slate-300 mx-auto mb-2 opacity-60" />
                <span>No goods have been received by the Warehouse team for this PR yet.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {receivings.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-slate-900 text-xs">
                          GRN: {rec.receivingNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Ref DN: <span className="font-medium text-slate-700">{rec.delivery?.suratJalan || "—"}</span> • PO:{" "}
                          <span className="font-mono text-blue-600">{rec.poNumber}</span>
                        </div>
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {rec.status}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <div>
                        <span className="text-slate-400 block">Received Date:</span>
                        <span className="font-medium text-slate-800">
                          {new Date(rec.receivedAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Received By (Warehouse):</span>
                        <span className="font-semibold text-emerald-800 truncate block">
                          {rec.receivedBy?.name || "Warehouse Staff"}
                          {rec.warehouse?.name ? ` (${rec.warehouse.name})` : ""}
                        </span>
                      </div>
                    </div>

                    {rec.details && rec.details.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/60">
                        <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider block mb-1">
                          Goods Received:
                        </span>
                        <div className="space-y-1">
                          {rec.details.map((rit) => (
                            <div
                              key={rit.id}
                              className="flex items-center justify-between text-[11px] text-slate-700 bg-white px-2 py-1 rounded border border-slate-100"
                            >
                              <span className="truncate pr-2">
                                {rit.item?.code ? `[${rit.item.code}] ` : ""}
                                {rit.item?.name || "Item"}
                              </span>
                              <span className="font-mono font-bold text-emerald-700 shrink-0">
                                {rit.qtyReceived} {rit.item?.unit || "Pcs"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
          </>
        )}
      </div>

      {showAdvancedMobile && (
        <div className="md:hidden pt-1">
          <button
            type="button"
            onClick={() => setMobileViewMode("SIMPLE")}
            className="w-full min-h-11 px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-muted/50 text-xs font-semibold text-foreground transition cursor-pointer"
          >
            Back to Summary View
          </button>
        </div>
      )}

      {/* Floating Action Bar jika Purchasing memilih item untuk dibuatkan PO */}
      {isPurchasingUser && selectedDetailIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-5 py-3 shadow-2xl flex items-center gap-4 sm:gap-6 border border-slate-700 animate-in fade-in slide-in-from-bottom duration-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {selectedDetailIds.length}
            </div>
            <div>
              <div className="text-xs font-bold text-white">Selected Items Ready for PO</div>
              <div className="text-[11px] text-slate-400">
                {selectedDetailIds.length} of {pendingDetails.length} pending items
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDetailIds([])}
              className="text-xs text-slate-400 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <Link
              href={`/purchasing/purchase-orders/new?prId=${pr.id}&detailIds=${selectedDetailIds.join(",")}`}
            >
              <Button
                variant="primary"
                className="!bg-blue-600 hover:!bg-blue-700 text-xs !py-1.5 !px-4 gap-1.5 shadow-md shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Create PO ({selectedDetailIds.length} Items)
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Sticky Mobile Approval Bar (< md — Mockup 02) */}
      {showMobileStickyApproval && (
        <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-background/95 backdrop-blur-md border-t border-border px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom,0.85rem))] shadow-lg">
          <div className="flex items-center gap-3 max-w-md mx-auto">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setShowRejectModal(true)}
              className="w-1/3 min-h-12 px-4 py-2.5 rounded-xl border border-rose-500/50 bg-transparent hover:bg-rose-500/10 text-rose-500 dark:text-rose-400 text-sm font-semibold flex items-center justify-center transition disabled:opacity-50 cursor-pointer"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setShowApproveDrawer(true)}
              className="flex-1 min-h-12 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              Approve PR
            </button>
          </div>
        </div>
      )}

      {/* Approve Drawer (Bottom Sheet on Mobile, Centered Card on Desktop — Screen 5) */}
      {showApproveDrawer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 animate-in fade-in duration-150">
          <div className="w-full sm:max-w-md bg-card text-card-foreground border-t sm:border border-border rounded-t-3xl sm:rounded-2xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))] sm:p-6 max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-1 sm:hidden" />

            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 stroke-[2.5]" />
            </div>

            <div className="space-y-1 text-center">
              <h3 className="text-base font-bold text-foreground">Approve This Request?</h3>
              <p className="text-xs text-muted-foreground">
                The PR will be forwarded to Purchasing for processing.
              </p>
            </div>

            <div className="rounded-xl bg-muted/50 border border-border p-3.5 flex items-center gap-3">
              <div className="size-9 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="font-mono text-sm font-bold text-foreground">{pr.prNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {pr.department} · {pr.details.length} items
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                placeholder="Add approval notes..."
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleApproval("APPROVE")}
                className="min-h-12 w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? "Processing..." : "Confirm Approval"}
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setShowApproveDrawer(false)}
                className="min-h-10 w-full rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Drawer (Bottom Sheet on Mobile, Centered Card on Desktop — Screen 5) */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 animate-in fade-in duration-150">
          <div className="w-full sm:max-w-md bg-card text-card-foreground border-t sm:border border-border rounded-t-3xl sm:rounded-2xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))] sm:p-6 max-h-[90dvh] overflow-y-auto shadow-2xl space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-1 sm:hidden" />

            <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
              <X className="w-6 h-6 stroke-[2.5]" />
            </div>

            <div className="space-y-1 text-center">
              <h3 className="text-base font-bold text-foreground">Reject This Request?</h3>
              <p className="text-xs text-muted-foreground">
                The request will be returned to the requester with the rejection reason.
              </p>
            </div>

            <div className="rounded-xl bg-muted/50 border border-border p-3.5 flex items-center gap-3">
              <div className="size-9 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="font-mono text-sm font-bold text-foreground">{pr.prNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {pr.department} · {pr.details.length} items
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">
                Rejection reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                placeholder="Enter rejection reason..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-background text-foreground border border-input rounded-xl focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={actionLoading || !rejectReason.trim()}
                onClick={() => handleApproval("REJECT")}
                className="min-h-12 w-full rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? "Rejecting..." : "Confirm Rejection"}
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setShowRejectModal(false)}
                className="min-h-10 w-full rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Delete Confirmation Dialog (shadcn/ui) */}
      <AlertDialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          if (!actionLoading) setShowDeleteDialog(open);
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Purchase Request {pr.prNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pr.status === "PENDING_APPROVAL"
                ? `PR from ${pr.department} (${pr.details.length} items) has not been approved by a Supervisor and will be permanently deleted. This action cannot be undone.`
                : `PR from ${pr.department} (${pr.details.length} items) will be permanently deleted. This action cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={actionLoading}
              onClick={handleDeletePR}
            >
              {actionLoading ? "Deleting..." : "Yes, Delete PR"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
