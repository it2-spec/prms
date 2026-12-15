"use client";

import { useState, useEffect } from "react";
import { PageTitle, Card, Badge, Button } from "@/components/ui";
import SearchableSelect from "@/components/SearchableSelect";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  User,
  Shield,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  X,
  AlertTriangle,
  Loader2,
  Building2,
  Warehouse as WarehouseIcon,
  Check,
  PenTool,
  FileSignature,
  Factory,
  Users as UsersIcon,
} from "lucide-react";
import SignatureModal from "@/components/SignatureModal";

type RoleName =
  | "PURCHASING"
  | "WAREHOUSE"
  | "SUPPLIER"
  | "ADMIN_PRODUKSI"
  | "ADMIN_INDIRECT"
  | "DEPT_APPROVER";

type UserData = {
  id: string;
  username: string;
  name: string;
  email: string | null;
  role: RoleName;
  roleId: string;
  supplierId: string | null;
  supplierName: string | null;
  warehouseId: string | null;
  warehouseName: string | null;
  departments?: string[];
  isActive: boolean;
  approvalLevel?: number;
  signatureImage?: string | null;
  mfaEnabled?: boolean;
  mfaRequired?: boolean;
  createdAt: string;
};

type SupplierOption = { id: string; name: string; code: string };
type WarehouseOption = { id: string; name: string; code: string };

const ROLE_META: Record<
  RoleName,
  { label: string; badgeClass: string; activeClass: string; icon: typeof Shield; desc: string }
> = {
  PURCHASING: {
    label: "Purchasing",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    activeClass: "border-indigo-500 bg-indigo-50/60 text-indigo-900 ring-2 ring-indigo-500/20",
    icon: Shield,
    desc: "Manage POs, master data & receivings",
  },
  WAREHOUSE: {
    label: "Warehouse",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    activeClass: "border-amber-500 bg-amber-50/60 text-amber-900 ring-2 ring-amber-500/20",
    icon: WarehouseIcon,
    desc: "Scan QR & confirm physical goods receipt",
  },
  SUPPLIER: {
    label: "Supplier",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    activeClass: "border-emerald-500 bg-emerald-50/60 text-emerald-900 ring-2 ring-emerald-500/20",
    icon: Building2,
    desc: "Print delivery notes, QR codes & track POs",
  },
  ADMIN_PRODUKSI: {
    label: "Production Admin",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    activeClass: "border-orange-500 bg-orange-50/60 text-orange-900 ring-2 ring-orange-500/20",
    icon: Factory,
    desc: "Create production dept PRs (Molding, Plating, Painting)",
  },
  ADMIN_INDIRECT: {
    label: "Indirect Admin",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    activeClass: "border-purple-500 bg-purple-50/60 text-purple-900 ring-2 ring-purple-500/20",
    icon: UsersIcon,
    desc: "Create indirect dept PRs (PP,QC,QA, Assembly, PPIC & Logistics, Maintenance, HR GA)",
  },
  DEPT_APPROVER: {
    label: "Dept Approver",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    activeClass: "border-rose-500 bg-rose-50/60 text-rose-900 ring-2 ring-rose-500/20",
    icon: CheckCircle,
    desc: "Dept Supervisor / Manager for internal PR approval",
  },
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserData[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState<RoleName | "ALL">("ALL");

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [form, setForm] = useState({
    username: "",
    name: "",
    email: "",
    password: "",
    role: "PURCHASING" as RoleName,
    supplierId: "",
    warehouseId: "",
    departments: [] as string[],
    isActive: true,
    approvalLevel: 0,
    mfaRequired: false,
  });

  const [signatureTarget, setSignatureTarget] = useState<UserData | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<UserData | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [resetMfaTarget, setResetMfaTarget] = useState<UserData | null>(null);
  const [resettingMfa, setResettingMfa] = useState(false);
  const [resetMfaError, setResetMfaError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [usersRes, suppRes, whRes] = await Promise.all([
        fetch("/api/master/users"),
        fetch("/api/master/suppliers"),
        fetch("/api/master/warehouses"),
      ]);
      const usersData = await usersRes.json();
      const suppData = await suppRes.json();
      const whData = await whRes.json();
      if (Array.isArray(usersData)) setUsers(usersData);
      if (Array.isArray(suppData)) setSuppliers(suppData);
      if (Array.isArray(whData)) setWarehouses(whData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditingUser(null);
    setForm({
      username: "",
      name: "",
      email: "",
      password: "",
      role: "PURCHASING",
      supplierId: "",
      warehouseId: "",
      departments: [],
      isActive: true,
      approvalLevel: 0,
      mfaRequired: false,
    });
    setError(null);
    setShowPassword(false);
    setShowModal(true);
  }

  function openEdit(u: UserData) {
    setEditingUser(u);
    setForm({
      username: u.username,
      name: u.name,
      email: u.email ?? "",
      password: "",
      role: u.role,
      supplierId: u.supplierId ?? "",
      warehouseId: u.warehouseId ?? "",
      departments: u.departments ?? [],
      isActive: u.isActive,
      approvalLevel: u.approvalLevel ?? 0,
      mfaRequired: Boolean(u.mfaRequired),
    });
    setError(null);
    setShowPassword(false);
    setShowModal(true);
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...(editingUser ? { id: editingUser.id } : {}),
        username: form.username.trim(),
        name: form.name.trim(),
        email: form.email.trim() || null,
        password: form.password,
        roleName: form.role,
        supplierId: form.role === "SUPPLIER" ? form.supplierId || null : null,
        warehouseId: form.role === "WAREHOUSE" ? form.warehouseId || null : null,
        departments:
          form.role === "ADMIN_PRODUKSI" ||
          form.role === "ADMIN_INDIRECT" ||
          form.role === "DEPT_APPROVER"
            ? form.departments
            : [],
        isActive: form.isActive,
        approvalLevel: form.role === "PURCHASING" ? form.approvalLevel : (form.role === "DEPT_APPROVER" ? 1 : 0),
        mfaRequired: form.mfaRequired,
      };

      const res = await fetch("/api/master/users", {
        method: editingUser ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "An error occurred while saving the account");
        return;
      }

      setShowModal(false);
      load();
    } catch (e: any) {
      setError(e.message || "Network error occurred");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(u: UserData) {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/master/users?id=${u.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Failed to delete user");
        return;
      }
      setDeleteConfirm(null);
      load();
    } catch (e: any) {
      setDeleteError(e.message || "An error occurred while deleting the user");
    } finally {
      setDeleting(false);
    }
  }

  async function handleResetMfa(u: UserData) {
    setResettingMfa(true);
    setResetMfaError(null);
    try {
      const res = await fetch("/api/master/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, action: "reset_mfa" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetMfaError(data.error || "Failed to reset 2FA");
        return;
      }
      setResetMfaTarget(null);
      load();
    } catch (e: any) {
      setResetMfaError(e.message || "An error occurred while resetting 2FA");
    } finally {
      setResettingMfa(false);
    }
  }

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchSearch =
      u.username.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q);
    const matchRole = filterRole === "ALL" || u.role === filterRole;
    return matchSearch && matchRole;
  });

  const stats = {
    total: users.length,
    purchasing: users.filter((u) => u.role === "PURCHASING").length,
    warehouse: users.filter((u) => u.role === "WAREHOUSE").length,
    supplier: users.filter((u) => u.role === "SUPPLIER").length,
    active: users.filter((u) => u.isActive).length,
  };

  return (
    <div className="space-y-6">
      <PageTitle
        title="Account Management"
        subtitle="Manage user accounts and system permissions"
        breadcrumb={["Master Data", "Account Management"]}
        action={
          <Button onClick={openCreate} variant="primary" className="gap-2">
            <Plus className="w-4 h-4" />
            Add Account
          </Button>
        }
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          {
            label: "Total Accounts",
            value: stats.total,
            color: "text-indigo-600 bg-indigo-50 border-indigo-100",
            icon: User,
            sub: `${stats.active} active accounts`,
          },
          {
            label: "Purchasing",
            value: stats.purchasing,
            color: "text-blue-600 bg-blue-50 border-blue-100",
            icon: Shield,
            sub: "Admin & procurement",
          },
          {
            label: "Warehouse",
            value: stats.warehouse,
            color: "text-amber-600 bg-amber-50 border-amber-100",
            icon: WarehouseIcon,
            sub: "Warehouse staff",
          },
          {
            label: "Supplier",
            value: stats.supplier,
            color: "text-emerald-600 bg-emerald-50 border-emerald-100",
            icon: Building2,
            sub: "Vendor partners",
          },
        ].map((s) => (
          <Card key={s.label} bodyClassName="!p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 font-medium mb-1">{s.label}</p>
                <p className="text-2xl font-bold text-slate-800">{s.value}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{s.sub}</p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${s.color}`}
              >
                <s.icon className="w-5 h-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search username, name, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div className="flex gap-1.5 flex-wrap items-center">
            <span className="text-xs font-medium text-slate-500 mr-1">Filter Role:</span>
            {(
              [
                "ALL",
                "PURCHASING",
                "WAREHOUSE",
                "SUPPLIER",
                "ADMIN_PRODUKSI",
                "ADMIN_INDIRECT",
                "DEPT_APPROVER",
              ] as const
            ).map((r) => (
              <button
                key={r}
                onClick={() => setFilterRole(r as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  filterRole === r
                    ? "bg-slate-900 text-white shadow-sm font-semibold"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {r === "ALL" ? "All" : ROLE_META[r]?.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-3 text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
              <span className="text-sm">Loading users...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-slate-400">
              <User className="w-10 h-10 opacity-30" />
              <p className="text-sm">
                {search || filterRole !== "ALL"
                  ? "No accounts match the selected filter"
                  : "No accounts registered yet"}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Role &amp; Level</th>
                  <th className="px-4 py-3">Signature</th>
                  <th className="px-4 py-3 hidden md:table-cell">Linked Entity</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0 border border-slate-200">
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800 text-sm">{u.name}</p>
                          {u.email ? (
                            <p className="text-xs text-slate-400">{u.email}</p>
                          ) : (
                            <p className="text-xs text-slate-300 italic">No email</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-mono text-xs font-medium">
                      {u.username}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${ROLE_META[u.role].badgeClass}`}
                        >
                          {ROLE_META[u.role].label}
                        </span>
                        {u.role === "PURCHASING" && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            {u.approvalLevel === 2
                              ? "⭐ President Director (L2 Final)"
                              : u.approvalLevel === 1
                              ? "🛡️ Manager (L1)"
                              : "Purchasing Staff"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.signatureImage ? (
                        <div
                          onClick={() => setSignatureTarget(u)}
                          className="group flex items-center gap-2 cursor-pointer p-1 rounded-lg hover:bg-slate-100 transition"
                          title="Click to update signature"
                        >
                          <div className="h-7 w-16 bg-white border border-slate-200 rounded flex items-center justify-center p-0.5 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={u.signatureImage}
                              alt="Signature"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <span className="text-[11px] text-emerald-600 font-medium group-hover:underline">
                            Signed
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSignatureTarget(u)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-500 hover:text-blue-600 hover:bg-blue-50 border border-dashed border-slate-300 transition"
                        >
                          <PenTool className="w-3 h-3" />
                          + Upload Signature
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {u.role === "SUPPLIER" && u.supplierName ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                          {u.supplierName}
                        </span>
                      ) : u.role === "WAREHOUSE" && u.warehouseName ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                          <WarehouseIcon className="w-3.5 h-3.5 text-amber-600" />
                          {u.warehouseName}
                        </span>
                      ) : u.departments && u.departments.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {u.departments.map((d) => (
                            <span
                              key={d}
                              className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-medium border border-slate-200"
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <Badge color={u.isActive ? "green" : "red"}>
                          {u.isActive ? "Active" : "Inactive"}
                        </Badge>
                        {u.mfaEnabled ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck className="w-3 h-3" />
                            2FA Active
                          </span>
                        ) : u.mfaRequired ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            2FA Required
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {u.mfaEnabled && (
                          <button
                            onClick={() => {
                              setResetMfaTarget(u);
                              setResetMfaError(null);
                            }}
                            className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-amber-50 transition-colors"
                            title="Reset User 2FA"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setSignatureTarget(u)}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition-colors"
                          title="Manage Signature"
                        >
                          <PenTool className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(u)}
                          className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                          title="Edit Account"
                        >
                          <Edit2 className="w-4 h-4 text-blue-600" />
                        </button>
                        <button
                          onClick={() => {
                            setDeleteConfirm(u);
                            setDeleteError(null);
                          }}
                          className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                          title="Delete Account"
                        >
                          <Trash2 className="w-4 h-4 text-rose-600" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && filtered.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 font-medium bg-slate-50/50">
            Showing {filtered.length} of {users.length} user accounts
          </div>
        )}
      </Card>

      {/* Create / Edit Account Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl border border-slate-100 flex flex-col max-h-[92vh] my-auto overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-slate-50/50">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80 shadow-xs">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingUser ? "Edit User Account" : "Add New User Account"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingUser
                      ? "Update permissions, login credentials, and linked entity"
                      : "Create new login credentials for internal staff or supplier partners"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="px-6 py-5 space-y-5 overflow-y-auto flex-1">
              {error && (
                <div className="bg-rose-50 border border-rose-200/80 rounded-xl px-4 py-3 text-xs text-rose-700 font-medium flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{error}</span>
                </div>
              )}

              {/* Role Selection Cards */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Role &amp; Permissions <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      "PURCHASING",
                      "WAREHOUSE",
                      "SUPPLIER",
                      "ADMIN_PRODUKSI",
                      "ADMIN_INDIRECT",
                      "DEPT_APPROVER",
                    ] as RoleName[]
                  ).map((r) => {
                    const isSelected = form.role === r;
                    const meta = ROLE_META[r];
                    const IconComp = meta.icon;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            role: r,
                            supplierId: "",
                            warehouseId: "",
                            departments:
                              r === "ADMIN_PRODUKSI"
                                ? ["Molding", "Plating", "Painting 1", "Painting 2"]
                                : r === "ADMIN_INDIRECT"
                                ? ["PP,QC,QA", "Assembly", "PPIC & Logistics", "Maintenance", "HR GA"]
                                : r === "DEPT_APPROVER"
                                ? ["Molding", "Painting 1"]
                                : [],
                          })
                        }
                        className={`group p-3.5 rounded-xl text-left border text-xs transition-all relative flex flex-col justify-between h-full ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20 shadow-xs"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 text-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                              isSelected
                                ? "bg-blue-600 text-white shadow-xs"
                                : "bg-slate-100 text-slate-500 group-hover:text-slate-700 group-hover:bg-slate-200/70"
                            }`}
                          >
                            <IconComp className="w-4 h-4" />
                          </div>
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <div>
                          <div className={`font-bold ${isSelected ? "text-blue-950" : "text-slate-800"}`}>
                            {meta.label}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
                            {meta.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Approval Level (Purchasing Only) */}
              {form.role === "PURCHASING" && (
                <div className="p-4 rounded-xl border border-indigo-200/90 bg-indigo-50/40 space-y-2">
                  <label className="block text-xs font-bold text-indigo-900">
                    PO Approval Level
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { level: 0, label: "Staff", desc: "PO Creator" },
                      { level: 1, label: "Manager", desc: "L1 Approval" },
                      { level: 2, label: "President Director", desc: "L2 Approval (Final)" },
                    ].map((opt) => (
                      <button
                        key={opt.level}
                        type="button"
                        onClick={() => setForm({ ...form, approvalLevel: opt.level })}
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          form.approvalLevel === opt.level
                            ? "border-indigo-600 bg-white ring-2 ring-indigo-500/20 font-semibold text-indigo-950 shadow-xs"
                            : "border-indigo-100 bg-white/70 hover:bg-white text-slate-700"
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10px] text-slate-500">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Name & Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
                    placeholder="e.g., Budi Santoso"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Login Username <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-mono text-sm">
                      @
                    </span>
                    <input
                      type="text"
                      className="w-full pl-8 pr-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
                      placeholder="username"
                      value={form.username}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          username: e.target.value.toLowerCase().replace(/\s/g, ""),
                        })
                      }
                      autoComplete="off"
                    />
                  </div>
                </div>
              </div>

              {/* Email & Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="email"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
                    placeholder="user@company.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password{" "}
                    {editingUser ? (
                      <span className="text-slate-400 font-normal">(leave blank to keep current)</span>
                    ) : (
                      <span className="text-rose-500">*</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all"
                      placeholder={editingUser ? "•••••••• (unchanged)" : "Minimum 6 characters"}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Linked Entity for Supplier */}
              {form.role === "SUPPLIER" && (
                <div className="p-4 rounded-xl border border-emerald-200/90 bg-emerald-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-emerald-600" />
                      Link to Supplier Partner <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-emerald-700 font-medium">Supplier Portal Access</span>
                  </div>
                  <SearchableSelect
                    options={suppliers
                      .filter((s: any) => s.isActive)
                      .map((s) => ({
                        value: s.id,
                        label: `${s.code} – ${s.name}`,
                      }))}
                    value={form.supplierId}
                    onChange={(val) => setForm({ ...form, supplierId: val })}
                    placeholder="-- Select Supplier --"
                    searchPlaceholder="Search supplier name or code..."
                  />
                  <p className="text-[11px] text-emerald-700/90 leading-relaxed">
                    This account will be linked to the Supplier Portal and can only view Purchase Orders and Deliveries for the selected supplier.
                  </p>
                </div>
              )}

              {/* Linked Entity for Warehouse */}
              {form.role === "WAREHOUSE" && (
                <div className="p-4 rounded-xl border border-amber-200/90 bg-amber-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <WarehouseIcon className="w-4 h-4 text-amber-600" />
                      Link to Warehouse Location <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-amber-700 font-medium">Physical Warehouse Assignment</span>
                  </div>
                  <SearchableSelect
                    options={warehouses
                      .filter((w: any) => w.isActive)
                      .map((w) => ({
                        value: w.id,
                        label: `${w.code} – ${w.name}`,
                      }))}
                    value={form.warehouseId}
                    onChange={(val) => setForm({ ...form, warehouseId: val })}
                    placeholder="-- Select Warehouse --"
                    searchPlaceholder="Search warehouse name or code..."
                  />
                  <p className="text-[11px] text-amber-700/90 leading-relaxed">
                    This account will be assigned to the selected warehouse when scanning QR codes and confirming physical goods receipts on-site.
                  </p>
                </div>
              )}

              {/* Linked Departments for Admin Produksi / Admin Indirect / Dept Approver */}
              {(form.role === "ADMIN_PRODUKSI" ||
                form.role === "ADMIN_INDIRECT" ||
                form.role === "DEPT_APPROVER") && (
                <div className="p-4 rounded-xl border border-indigo-200/90 bg-indigo-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <Factory className="w-4 h-4 text-indigo-600" />
                      Assigned Departments <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-indigo-700 font-medium">Multiple selection allowed</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Select which departments this user can create or approve Purchase Requests (PR) for:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    {(form.role === "ADMIN_PRODUKSI"
                      ? ["Molding", "Plating", "Painting 1", "Painting 2"]
                      : form.role === "ADMIN_INDIRECT"
                      ? ["PP,QC,QA", "Assembly", "PPIC & Logistics", "Maintenance", "HR GA"]
                      : [
                          "Molding",
                          "Plating",
                          "Painting 1",
                          "Painting 2",
                          "PP,QC,QA",
                          "Assembly",
                          "PPIC & Logistics",
                          "Maintenance",
                          "HR GA",
                        ]
                    ).map((dept) => {
                      const isChecked = form.departments.includes(dept);
                      return (
                        <label
                          key={dept}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? "bg-white border-indigo-500 text-indigo-950 font-semibold ring-1 ring-indigo-500/20 shadow-2xs"
                              : "bg-white/60 border-slate-200 text-slate-700 hover:bg-white"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...form.departments, dept]
                                : form.departments.filter((d) => d !== dept);
                              setForm({ ...form, departments: next });
                            }}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>{dept}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Require 2FA Toggle */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                <div>
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    Require Two-Factor Authentication (2FA)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {form.mfaRequired
                      ? "User must verify with an Authenticator app on every sign-in (setup forced on next login if not configured)."
                      : "Optional: user may still enable 2FA from their profile menu."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, mfaRequired: !form.mfaRequired })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    form.mfaRequired ? "bg-blue-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      form.mfaRequired ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Status Switch (Edit Mode Only) */}
              {editingUser && (
                <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <div>
                    <p className="text-xs font-bold text-slate-800">User Account Status</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {form.isActive
                        ? "Account is active and permitted to log in"
                        : "Account is deactivated (login access blocked)"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, isActive: !form.isActive })}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      form.isActive ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        form.isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50/90 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowModal(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleSave}
                disabled={saving}
                className="min-w-[145px]"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                {saving
                  ? "Saving..."
                  : editingUser
                  ? "Save Changes"
                  : "Create User Account"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">Delete User Account?</h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  You are about to delete account{" "}
                  <strong className="text-slate-900 font-mono">@{deleteConfirm.username}</strong> (
                  {deleteConfirm.name}) with role{" "}
                  <strong className="text-slate-800">{deleteConfirm.role}</strong>.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-amber-50 p-3.5 text-xs text-amber-800 border border-amber-200/80 leading-relaxed">
              <strong>Warning:</strong> Account deletion is permanent. If this account has performed
              transactions or appears in the system audit log, we recommend{" "}
              <strong>deactivating the account</strong> instead to preserve system history.
            </div>

            {deleteError && (
              <div className="rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200 font-medium">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="secondary"
                disabled={deleting}
                onClick={() => setDeleteConfirm(null)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete(deleteConfirm)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 shadow-sm transition-colors disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                {deleting ? "Deleting..." : "Yes, Delete Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset 2FA Confirmation Modal */}
      {resetMfaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-100 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">Reset Two-Factor Authentication?</h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  You are resetting 2FA for{" "}
                  <strong className="text-slate-900 font-mono">@{resetMfaTarget.username}</strong> ({resetMfaTarget.name}).
                  Their existing authenticator secret and recovery codes will be cleared.
                </p>
              </div>
            </div>

            {resetMfaError && (
              <div className="rounded-xl bg-rose-50 p-3.5 text-xs text-rose-700 border border-rose-200 font-medium">
                {resetMfaError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="secondary"
                disabled={resettingMfa}
                onClick={() => setResetMfaTarget(null)}
              >
                Cancel
              </Button>
              <button
                type="button"
                disabled={resettingMfa}
                onClick={() => handleResetMfa(resetMfaTarget)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 shadow-sm transition-colors disabled:opacity-50"
              >
                {resettingMfa && <Loader2 className="w-4 h-4 animate-spin" />}
                {resettingMfa ? "Resetting..." : "Yes, Reset 2FA"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Signature Modal */}
      {signatureTarget && (
        <SignatureModal
          isOpen={!!signatureTarget}
          onClose={() => setSignatureTarget(null)}
          userName={signatureTarget.name}
          userId={signatureTarget.id}
          currentSignature={signatureTarget.signatureImage}
          onSaved={(newSig) => {
            setUsers((prev) =>
              prev.map((u) => (u.id === signatureTarget.id ? { ...u, signatureImage: newSig } : u))
            );
          }}
        />
      )}
    </div>
  );
}
