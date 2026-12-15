"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { PageTitle, Card, Badge, Button, statusColor } from "@/components/ui";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  History,
  X,
  TrendingUp,
  TrendingDown,
  Minus,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ExternalLink,
  FileText,
  Building2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  formatMoney,
  formatAccountingNumber,
  formatAccountingInputValue,
  parseAccountingInput,
} from "@/lib/format";

type ItemSupplierSummary = {
  supplierId: string;
  code: string;
  name: string;
  poCount: number;
  lastUnitPrice: number | null;
  currency: "IDR" | "JPY" | "USD";
  lastPoDate: string | null;
  lastPoNumber: string | null;
  isManualLink: boolean;
};

type SupplierOption = {
  id: string;
  code: string;
  name: string;
};

type ItemData = {
  id: string;
  code: string;
  name: string;
  unit: string | null;
  packageUnit: string | null;
  packageSize: number | null;
  lastUnitPrice: number | null;
  description: string | null;
  isActive: boolean;
  _count?: { priceHistories: number };
  suppliers?: ItemSupplierSummary[];
};

type PriceHistory = {
  id: string;
  oldUnitPrice: number | null;
  newUnitPrice: number;
  source: string | null;
  changedAt: string;
};

type LinkedTransactions = {
  purchaseOrders?: Array<{
    id: string;
    poNumber: string;
    status: string;
    poDate?: string;
    supplierName?: string;
    qty?: number;
  }>;
  deliveries?: Array<{
    id: string;
    deliveryNumber: string;
    suratJalan: string;
    shipDate?: string;
    qty?: number;
  }>;
  receivings?: Array<{
    id: string;
    receivingNumber: string;
    receivedAt?: string;
    qty?: number;
  }>;
};

const formatRp = (val: number | string | null | undefined) => {
  if (val == null || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  return formatMoney(num, "IDR");
};

function hasItemPackaging(item: Pick<ItemData, "packageUnit" | "packageSize">): boolean {
  return Boolean(
    item.packageUnit &&
      item.packageUnit.trim() !== "" &&
      item.packageSize != null &&
      Number(item.packageSize) > 1
  );
}

export default function ItemsPage() {
  const router = useRouter();
  const [items, setItems] = useState<ItemData[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemData | null>(null);
  const [formData, setFormData] = useState({
    code: "",
    name: "",
    unit: "kg",
    packageUnit: "Pail",
    packageSize: "15",
    lastUnitPrice: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Delete modal UI states
  const [deleteTarget, setDeleteTarget] = useState<ItemData | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteLinkedTx, setDeleteLinkedTx] = useState<LinkedTransactions | null>(null);
  const [toastSuccess, setToastSuccess] = useState<string | null>(null);

  // Price history modal
  const [historyItem, setHistoryItem] = useState<ItemData | null>(null);
  const [historyData, setHistoryData] = useState<PriceHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Supplier breakdown & management modal
  const [allSuppliers, setAllSuppliers] = useState<SupplierOption[]>([]);
  const [supplierFilter, setSupplierFilter] = useState<string>("");
  const [supplierModalItem, setSupplierModalItem] = useState<ItemData | null>(null);
  const [addSupplierId, setAddSupplierId] = useState<string>("");
  const [addSupplierPrice, setAddSupplierPrice] = useState<string>("");
  const [supplierSaving, setSupplierSaving] = useState<boolean>(false);
  const [supplierError, setSupplierError] = useState<string | null>(null);

  // Export Excel
  const [exporting, setExporting] = useState(false);
  async function handleExportExcel() {
    setExporting(true);
    try {
      const res = await fetch("/api/master/items/export");
      if (!res.ok) throw new Error("Failed to download Excel file");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `master-item-velto-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e: any) {
      alert(e.message || "Failed to export Excel file");
    } finally {
      setExporting(false);
    }
  }

  async function loadItems(): Promise<ItemData[] | null> {
    setLoading(true);
    try {
      const res = await fetch("/api/master/items?includeSuppliers=true");
      const data = await res.json();
      if (Array.isArray(data)) {
        setItems(data);
        return data;
      }
      return null;
    } catch (e) {
      console.error(e);
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
    fetch("/api/master/suppliers")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAllSuppliers(
            data
              .filter((s: any) => s.isActive !== false)
              .map((s: any) => ({ id: s.id, code: s.code, name: s.name }))
          );
        }
      })
      .catch(() => {});
  }, []);

  function handleOpenSupplierModal(item: ItemData) {
    setSupplierModalItem(item);
    setAddSupplierId("");
    setAddSupplierPrice("");
    setSupplierError(null);
  }

  async function handleAddManualSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierModalItem || !addSupplierId) return;
    setSupplierSaving(true);
    setSupplierError(null);
    try {
      const res = await fetch(`/api/master/items/${supplierModalItem.id}/suppliers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: addSupplierId,
          unitPrice: addSupplierPrice ? Number(addSupplierPrice) || 0 : 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to add supplier");
      setAddSupplierId("");
      setAddSupplierPrice("");
      const updated = await loadItems();
      if (updated) {
        const refreshed = updated.find((it) => it.id === supplierModalItem.id);
        if (refreshed) setSupplierModalItem(refreshed);
      }
    } catch (err: any) {
      setSupplierError(err?.message || "Failed to add supplier");
    } finally {
      setSupplierSaving(false);
    }
  }

  async function handleRemoveManualSupplier(supplierId: string) {
    if (!supplierModalItem) return;
    setSupplierSaving(true);
    setSupplierError(null);
    try {
      const res = await fetch(
        `/api/master/items/${supplierModalItem.id}/suppliers?supplierId=${encodeURIComponent(
          supplierId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to remove supplier link");
      const updated = await loadItems();
      if (updated) {
        const refreshed = updated.find((it) => it.id === supplierModalItem.id);
        if (refreshed) setSupplierModalItem(refreshed);
      }
    } catch (err: any) {
      setSupplierError(err?.message || "Failed to remove supplier link");
    } finally {
      setSupplierSaving(false);
    }
  }

  function handleOpenCreate() {
    setEditingItem(null);
    setFormData({
      code: "",
      name: "",
      unit: "kg",
      packageUnit: "Pail",
      packageSize: "15",
      lastUnitPrice: "",
      description: "",
    });
    setError(null);
    setShowModal(true);
  }

  function handleOpenEdit(item: ItemData) {
    setEditingItem(item);
    setFormData({
      code: item.code,
      name: item.name,
      unit: item.unit || "kg",
      packageUnit: item.packageUnit || "Pail",
      packageSize: item.packageSize ? String(item.packageSize) : "1",
      lastUnitPrice: item.lastUnitPrice ? String(item.lastUnitPrice) : "",
      description: item.description || "",
    });
    setError(null);
    setShowModal(true);
  }

  async function handleOpenHistory(item: ItemData) {
    setHistoryItem(item);
    setHistoryData([]);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/master/items/price-history?itemId=${item.id}`);
      const data = await res.json();
      if (Array.isArray(data)) setHistoryData(data);
    } catch (e) {
      console.error(e);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const url = "/api/master/items";
      const method = editingItem ? "PUT" : "POST";
      const body = editingItem
        ? { id: editingItem.id, ...formData, isActive: editingItem.isActive }
        : formData;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save item");

      setShowModal(false);
      loadItems();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(item: ItemData) {
    try {
      await fetch("/api/master/items", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item, isActive: !item.isActive }),
      });
      loadItems();
    } catch (e) {
      console.error(e);
    }
  }

  function handleOpenDelete(item: ItemData) {
    setDeleteTarget(item);
    setDeleteError(null);
    setDeleteLinkedTx(null);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    setDeleteLinkedTx(null);
    try {
      const res = await fetch(`/api/master/items?id=${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Failed to delete item");
        if (data.transactions) {
          setDeleteLinkedTx(data.transactions);
        }
        setDeleting(false);
        return;
      }

      setToastSuccess(`Item ${deleteTarget.code} — ${deleteTarget.name} deleted successfully.`);
      setTimeout(() => setToastSuccess(null), 5000);
      setDeleteTarget(null);
      setDeleteLinkedTx(null);
      loadItems();
    } catch (e: any) {
      setDeleteError(e?.message || "An error occurred while contacting the server");
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeactivateFromModal() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch("/api/master/items", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...deleteTarget, isActive: false }),
      });
      setToastSuccess(`Item ${deleteTarget.code} status changed to Inactive.`);
      setTimeout(() => setToastSuccess(null), 5000);
      setDeleteTarget(null);
      setDeleteLinkedTx(null);
      loadItems();
    } catch (e: any) {
      setDeleteError(e?.message || "Failed to deactivate item");
    } finally {
      setDeleting(false);
    }
  }

  const filteredItems = items.filter((i) => {
    const q = search.trim().toLowerCase();
    const matchesText =
      !q ||
      i.code.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q) ||
      (i.unit && i.unit.toLowerCase().includes(q)) ||
      (i.suppliers || []).some(
        (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
      );

    if (!matchesText) return false;

    if (supplierFilter === "MULTI") {
      return (i.suppliers?.length ?? 0) >= 2;
    }
    if (supplierFilter === "NONE") {
      return (i.suppliers?.length ?? 0) === 0;
    }
    if (supplierFilter) {
      return (i.suppliers || []).some((s) => s.supplierId === supplierFilter);
    }
    return true;
  });

  // Computed: harga per kemasan (hanya untuk item berkemasan: ada packageUnit & packageSize > 1)
  function hargaPerKemasan(item: ItemData): number | null {
    if (item.lastUnitPrice == null || !hasItemPackaging(item)) return null;
    return Number(item.lastUnitPrice) * Number(item.packageSize);
  }

  return (
    <div className="space-y-4">
      <PageTitle
        title="Master Items"
        subtitle="Manage master item & material data"
        breadcrumb={["Master Data", "Items"]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={handleExportExcel}
              disabled={exporting}
              variant="secondary"
              className="gap-2 text-xs"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              {exporting ? "Exporting..." : "Export Excel"}
            </Button>
            <Button
              onClick={() => router.push("/purchasing/items/import")}
              variant="secondary"
              className="gap-2 text-xs"
            >
              <FileSpreadsheet className="w-4 h-4" /> Import Excel
            </Button>
            <Button onClick={handleOpenCreate} variant="primary" className="gap-2 text-xs">
              <Plus className="w-4 h-4" /> Add Item
            </Button>
          </div>
        }
      />

      {/* Toast Notifikasi Sukses */}
      {toastSuccess && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3 text-emerald-800 text-xs shadow-xs animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastSuccess}</span>
          </div>
          <button
            onClick={() => setToastSuccess(null)}
            className="p-1 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search code, item name, or supplier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-border bg-background text-foreground rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 sm:w-64 cursor-pointer"
          >
            <option value="">All Suppliers</option>
            <option value="MULTI">Multi-Supplier (≥ 2 Vendors)</option>
            <option value="NONE">No Supplier Assigned</option>
            {allSuppliers.map((sup) => (
              <option key={sup.id} value={sup.id}>
                {sup.code ? `${sup.code} - ` : ""}
                {sup.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 font-medium shrink-0">
            Total: {filteredItems.length} Items
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Purchasing Code</th>
                <th className="px-4 py-3 whitespace-nowrap">Description</th>
                <th className="px-4 py-3 whitespace-nowrap">Supplier</th>
                <th className="px-4 py-3 whitespace-nowrap text-center">Package Unit</th>
                <th className="px-4 py-3 whitespace-nowrap text-center">Package Size</th>
                <th className="px-4 py-3 whitespace-nowrap text-center">Unit</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Unit Price</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Price / Package</th>
                <th className="px-4 py-3 whitespace-nowrap text-center">Status</th>
                <th className="px-4 py-3 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Loading items...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    No items found.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const hargaKemasan = hargaPerKemasan(item);
                  const histCount = item._count?.priceHistories ?? 0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {item.name}
                        {item.description && (
                          <div className="text-xs text-slate-400 mt-0.5">{item.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleOpenSupplierModal(item)}
                          className="flex flex-wrap items-center gap-1 text-left cursor-pointer group"
                          title="Click to view details & manage suppliers"
                        >
                          {item.suppliers && item.suppliers.length > 0 ? (
                            <>
                              {item.suppliers.slice(0, 2).map((s) => (
                                <span
                                  key={s.supplierId}
                                  title={`${s.name} (${s.poCount > 0 ? `${s.poCount} PO` : "Manual"})`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/25 group-hover:border-blue-500/50 transition"
                                >
                                  <span className="truncate max-w-[110px]">
                                    {s.code || s.name}
                                  </span>
                                  {s.poCount > 0 && (
                                    <span className="text-[10px] opacity-75">
                                      ({s.poCount})
                                    </span>
                                  )}
                                </span>
                              ))}
                              {item.suppliers.length > 2 && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                                  +{item.suppliers.length - 2}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-muted-foreground hover:text-foreground border border-dashed border-border">
                              <Plus className="w-3 h-3" />
                              Supplier
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {hasItemPackaging(item) ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold">
                            {item.packageUnit}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-slate-700 text-xs">
                        {hasItemPackaging(item) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 font-mono">
                            {formatAccountingNumber(Number(item.packageSize), 2)} {item.unit || "kg"}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          {item.unit || "—"}
                        </span>
                      </td>
                      <td
                        onClick={() => handleOpenEdit(item)}
                        className="px-4 py-3 text-right font-mono text-slate-800 hover:text-blue-600 text-xs whitespace-nowrap cursor-pointer transition-colors"
                        title="Click to update price / edit item"
                      >
                        {formatRp(item.lastUnitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 text-xs whitespace-nowrap">
                        {hargaKemasan != null ? formatRp(hargaKemasan) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge color={item.isActive ? "green" : "red"}>
                          {item.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Price history */}
                          <button
                            onClick={() => handleOpenHistory(item)}
                            className="p-1.5 text-slate-400 hover:text-violet-600 rounded-lg hover:bg-violet-50 relative"
                            title={`Price History (${histCount} changes)`}
                          >
                            <History className="w-4 h-4" />
                            {histCount > 0 && (
                              <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-violet-500 text-white text-[9px] rounded-full flex items-center justify-center font-bold">
                                {histCount > 9 ? "9+" : histCount}
                              </span>
                            )}
                          </button>
                          <button
                            onClick={() => handleToggleStatus(item)}
                            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                            title={item.isActive ? "Deactivate" : "Activate"}
                          >
                            {item.isActive ? <XCircle className="w-4 h-4 text-amber-500" /> : <CheckCircle className="w-4 h-4 text-emerald-500" />}
                          </button>
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="Edit Item & Update Price"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenDelete(item)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Modal Form Add/Edit ─────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingItem ? "Edit Item" : "Add New Item"}
              </h3>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {error && (
              <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Item Code (Purchasing) *
                </label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  placeholder="e.g., ITM-001"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name (Description) *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Washing Thinner PP"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {/* Packaging Info */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-xs font-semibold text-slate-600 mb-2">Packaging Information</p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Package Unit</label>
                    <input
                      type="text"
                      value={formData.packageUnit}
                      onChange={(e) => setFormData({ ...formData, packageUnit: e.target.value })}
                      placeholder="Pail / Can / Drum"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Package Size</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.packageSize}
                      onChange={(e) => setFormData({ ...formData, packageSize: e.target.value })}
                      placeholder="15"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Unit (Weight / Measure)</label>
                    <input
                      type="text"
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      placeholder="kg / ltr"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 italic mt-2">
                  ➜ 1 {formData.packageUnit || "Pail"} = {formData.packageSize || "15"} {formData.unit || "kg"}
                </p>
              </div>

              {/* Price Info */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-amber-900">Update Unit Price (Manual / Auto from PO)</p>
                  <span className="text-[10px] text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-full font-medium">
                    Recorded in Price History
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Price per {formData.unit || "kg"} (Rp)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.lastUnitPrice}
                    onChange={(e) => setFormData({ ...formData, lastUnitPrice: e.target.value })}
                    placeholder="e.g., 45000"
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/20 font-mono text-slate-800"
                  />
                  {formData.lastUnitPrice && formData.packageSize && (
                    <p className="text-[11px] text-amber-800 font-medium mt-1.5 flex items-center gap-1">
                      <span>➜ Estimated Price per {formData.packageUnit || "Package"}:</span>
                      <strong className="font-mono text-slate-900">
                        Rp {(Number(formData.lastUnitPrice) * Number(formData.packageSize)).toLocaleString("id-ID")}
                      </strong>
                    </p>
                  )}
                  <p className="text-[11px] text-amber-700/80 mt-1 leading-relaxed">
                    You can update the price manually here at any time. Price changes are automatically recorded in this item&apos;s <strong>Price Change History</strong>.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Additional item notes..."
                  rows={2}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Item"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal History Harga ─────────────────────────────────────────────── */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Price History</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {historyItem.code} — {historyItem.name}
                </p>
              </div>
              <button onClick={() => setHistoryItem(null)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {/* Current price */}
            <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-100">
              <div>
                <p className="text-xs text-emerald-600 font-semibold">Current Price</p>
                <p className="text-base font-bold text-emerald-800 font-mono">
                  {formatRp(historyItem.lastUnitPrice)}/{historyItem.unit || "kg"}
                </p>
                {historyItem.lastUnitPrice != null && hasItemPackaging(historyItem) && (
                  <p className="text-xs text-emerald-600 font-mono">
                    = {formatRp(Number(historyItem.lastUnitPrice) * Number(historyItem.packageSize))}/{historyItem.packageUnit}
                  </p>
                )}
              </div>
            </div>

            {/* History list */}
            <div className="max-h-80 overflow-y-auto space-y-2">
              {historyLoading ? (
                <p className="text-center text-sm text-slate-400 py-8">Loading price history...</p>
              ) : historyData.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">
                  No price change history yet.<br />
                  <span className="text-xs">Prices are automatically recorded when uploading Batch POs.</span>
                </p>
              ) : (
                historyData.map((h, idx) => {
                  const oldPrice = h.oldUnitPrice != null ? Number(h.oldUnitPrice) : null;
                  const newPrice = Number(h.newUnitPrice);
                  const isUp = oldPrice != null && newPrice > oldPrice;
                  const isDown = oldPrice != null && newPrice < oldPrice;
                  return (
                    <div key={h.id} className="flex items-start gap-3 p-3 rounded-lg border border-slate-100 hover:bg-slate-50">
                      <div className={`mt-0.5 p-1.5 rounded-full flex-shrink-0 ${isUp ? "bg-rose-100" : isDown ? "bg-emerald-100" : "bg-slate-100"}`}>
                        {isUp ? (
                          <TrendingUp className="w-3.5 h-3.5 text-rose-500" />
                        ) : isDown ? (
                          <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-500 line-through">
                            {oldPrice != null ? formatRp(oldPrice) : "New price"}
                          </span>
                          <span className="text-slate-300">→</span>
                          <span className={`font-mono text-sm font-bold ${isUp ? "text-rose-600" : isDown ? "text-emerald-600" : "text-slate-700"}`}>
                            {formatRp(newPrice)}
                          </span>
                          <span className="text-slate-400 text-xs">/{historyItem.unit || "kg"}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] text-violet-600 font-medium">{h.source || "—"}</span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(h.changedAt).toLocaleString("id-ID", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                      </div>
                      {idx === 0 && (
                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-semibold flex-shrink-0">
                          Latest
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button variant="secondary" onClick={() => setHistoryItem(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ── Modal Konfirmasi Hapus Item UI ──────────────────────────────────── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 border border-slate-100">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 shadow-xs">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">Delete Master Item?</h3>
                <p className="mt-1 text-xs text-slate-600">
                  You are about to delete the following item from the master database.
                </p>
              </div>
            </div>

            {/* Item Details Card */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">Item Code</span>
                <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {deleteTarget.code}
                </span>
              </div>
              <div className="flex justify-between items-start pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">Item Name</span>
                <span className="font-semibold text-slate-800 text-right max-w-[240px]">
                  {deleteTarget.name}
                </span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">Packaging Spec</span>
                <span className="text-slate-700 font-medium">
                  {deleteTarget.packageSize ? `${Number(deleteTarget.packageSize)} ${deleteTarget.unit || "kg"}` : "—"}{" "}
                  / {deleteTarget.packageUnit || "—"}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Last Master Price</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatRp(deleteTarget.lastUnitPrice)}
                </span>
              </div>
            </div>

            {/* Warning & Protection Alert */}
            {!deleteLinkedTx && (
              <div className="rounded-xl bg-amber-50/80 p-3 text-xs text-amber-900 border border-amber-200/80 leading-relaxed">
                <div className="font-semibold text-amber-950 mb-0.5 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Transaction Integrity Protection</span>
                </div>
                <p className="text-[11px] text-amber-900/90">
                  Items recorded in Purchase Orders (PO), Deliveries, or Receivings are protected by the system and cannot be permanently deleted. Instead, you can choose to <strong>deactivate</strong> the item.
                </p>
              </div>
            )}

            {/* Error Alert if delete fails */}
            {deleteError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 border border-rose-200 leading-relaxed flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1 font-medium">{deleteError}</div>
              </div>
            )}

            {/* Linked PO Transactions List */}
            {deleteLinkedTx?.purchaseOrders && deleteLinkedTx.purchaseOrders.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-blue-950 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-blue-600" />
                    Referenced in {deleteLinkedTx.purchaseOrders.length} Purchase Order(s):
                  </span>
                  <span className="text-[10px] text-blue-700 font-semibold bg-white px-2 py-0.5 rounded border border-blue-200">
                    Click PO No. to open
                  </span>
                </div>

                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {deleteLinkedTx.purchaseOrders.map((po) => (
                    <Link
                      key={po.id}
                      href={`/purchasing/purchase-orders/${po.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-blue-200/80 hover:border-blue-400 hover:bg-blue-50/80 transition-all text-xs group shadow-2xs"
                      title={`Open ${po.poNumber} in a new tab`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-mono font-bold text-blue-600 group-hover:underline">
                          <span>{po.poNumber}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-blue-500 opacity-70 group-hover:opacity-100" />
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Supplier: {po.supplierName || "-"}
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <Badge color={statusColor(po.status)}>{po.status}</Badge>
                        <div className="font-mono text-[10px] text-slate-400">
                          Qty: {po.qty ?? 0}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="rounded-lg bg-white/80 p-2.5 border border-blue-200/60 text-[11px] text-slate-600 space-y-1">
                  <p className="font-semibold text-blue-950 flex items-center gap-1">
                    💡 <span>How to Delete This Item:</span>
                  </p>
                  <p className="leading-snug">
                    Click a PO number link above to open the document in a new tab. If the PO is still in <strong>DRAFT</strong> or <strong>REVISION</strong> status, you can edit or remove the item line from that PO first.
                  </p>
                </div>
              </div>
            )}

            {/* Other Delivery / Receiving Transactions */}
            {((deleteLinkedTx?.deliveries && deleteLinkedTx.deliveries.length > 0) ||
              (deleteLinkedTx?.receivings && deleteLinkedTx.receivings.length > 0)) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5 text-slate-700">
                <div className="font-semibold text-slate-900 text-xs">
                  Delivery &amp; Physical Receiving History:
                </div>
                {deleteLinkedTx.deliveries && deleteLinkedTx.deliveries.length > 0 && (
                  <p className="text-[11px]">
                    📦 Referenced in {deleteLinkedTx.deliveries.length} Delivery Note(s) ({deleteLinkedTx.deliveries.map(d => d.suratJalan || d.deliveryNumber).slice(0, 3).join(", ")})
                  </p>
                )}
                {deleteLinkedTx.receivings && deleteLinkedTx.receivings.length > 0 && (
                  <p className="text-[11px]">
                    🏢 Referenced in {deleteLinkedTx.receivings.length} Warehouse Receiving Record(s) ({deleteLinkedTx.receivings.map(r => r.receivingNumber).slice(0, 3).join(", ")})
                  </p>
                )}
                <p className="text-[10px] text-slate-500 italic">
                  Note: Physical delivery records already received at the warehouse cannot be deleted to preserve stock history.
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {deleteLinkedTx ? (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeactivateFromModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  title="Set item status to Inactive without deleting PO history"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Deactivate Item Only</span>
                </button>
              ) : <div />}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={deleting}
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteError(null);
                    setDeleteLinkedTx(null);
                  }}
                >
                  {deleteLinkedTx ? "Close" : "Cancel"}
                </Button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      <span>{deleteLinkedTx ? "Retry Delete" : "Yes, Delete Item"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Detail & Kelola Supplier per Item ───────────────────────────── */}
      {supplierModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-primary shrink-0" />
                  <h3 className="text-sm font-bold text-foreground">Purchasing Suppliers</h3>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  <span className="font-mono font-semibold text-foreground">
                    {supplierModalItem.code}
                  </span>{" "}
                  - {supplierModalItem.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupplierModalItem(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {supplierError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{supplierError}</span>
                </div>
              )}

              {/* Daftar Supplier yang Pernah PO / Terdaftar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    Linked Suppliers ({supplierModalItem.suppliers?.length ?? 0})
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    From PO history &amp; manual vendor list
                  </span>
                </div>

                {!supplierModalItem.suppliers || supplierModalItem.suppliers.length === 0 ? (
                  <div className="p-5 rounded-xl border border-dashed border-border bg-muted/30 text-center text-xs text-muted-foreground">
                    This item has never been ordered on a PO and has no registered suppliers yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                    {supplierModalItem.suppliers.map((sup) => (
                      <div
                        key={sup.supplierId}
                        className="p-3 bg-card flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-foreground">{sup.name}</span>
                            {sup.code && (
                              <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono text-[10px] border border-border">
                                {sup.code}
                              </span>
                            )}
                            {sup.poCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-semibold border border-blue-500/30">
                                {sup.poCount} PO
                              </span>
                            )}
                            {sup.isManualLink && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold border border-emerald-500/30">
                                Manual
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>
                              Last price:{" "}
                              <strong className="text-foreground">
                                {sup.lastUnitPrice != null
                                  ? formatMoney(sup.lastUnitPrice, sup.currency)
                                  : "-"}
                              </strong>
                            </span>
                            {sup.lastPoDate && (
                              <span>
                                Last PO:{" "}
                                {new Date(sup.lastPoDate).toLocaleDateString("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                                {sup.lastPoNumber ? ` (${sup.lastPoNumber})` : ""}
                              </span>
                            )}
                          </div>
                        </div>

                        {sup.isManualLink && (
                          <button
                            type="button"
                            disabled={supplierSaving}
                            onClick={() => handleRemoveManualSupplier(sup.supplierId)}
                            title="Remove this manual supplier"
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add Alternative Supplier Form */}
              <form
                onSubmit={handleAddManualSupplier}
                className="p-3.5 rounded-xl border border-border bg-muted/40 space-y-2.5"
              >
                <p className="text-xs font-bold text-foreground">Add Alternative Supplier</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={addSupplierId}
                    onChange={(e) => setAddSupplierId(e.target.value)}
                    required
                    className="sm:col-span-7 px-3 py-2 text-xs rounded-lg border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">-- Select Supplier --</option>
                    {allSuppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.code ? `[${sup.code}] ` : ""}
                        {sup.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Price (optional)"
                    value={formatAccountingInputValue(addSupplierPrice)}
                    onChange={(e) => setAddSupplierPrice(parseAccountingInput(e.target.value))}
                    className="sm:col-span-3 px-3 py-2 text-xs text-right font-semibold rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="submit"
                    disabled={supplierSaving || !addSupplierId}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{supplierSaving ? "..." : "Add"}</span>
                  </button>
                </div>
              </form>
            </div>

            <div className="px-5 py-3 border-t border-border bg-muted/30 flex justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSupplierModalItem(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
