"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Building2,
  Package,
  Wrench,
  Loader2,
  X,
  ArrowRight,
  Save,
  FileEdit,
  Boxes,
} from "lucide-react";
import { formatMoney } from "@/lib/format";

export type ParsedItemPreview = {
  itemId: string;
  matchedItemName: string | null;
  matchedItemCode: string | null;
  description: string;
  partNo: string | null;
  specification: string | null;
  packageSpec: string | null;
  qty: number;
  unit: string;
  unitPrice: number;
  amount: number;
  itemType: "GOODS" | "SERVICE";
  isMatched: boolean;
};

export type ParsedPoPreview = {
  poNumber: string;
  poDate: string | null;
  supplierName: string;
  matchedSupplierId: string;
  matchedWarehouseId: string;
  warehouseName: string;
  department: string | null;
  purposeProject: string | null;
  destinationArea?: string | null;
  expectedDelivery: string | null;
  deliveryDateType: "DATE" | "MONTH" | null;
  notes: string | null;
  items: ParsedItemPreview[];
};

export default function UploadPoExcelModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedPoPreview | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function resetState() {
    setFile(null);
    setLoading(false);
    setSaving(false);
    setError(null);
    setSuccessMsg(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleClose() {
    setIsOpen(false);
    resetState();
  }

  async function handleFileProcess(selectedFile: File) {
    setFile(selectedFile);
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const fd = new FormData();
      fd.append("file", selectedFile);

      const res = await fetch("/api/parse-po-excel", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Gagal memproses file Excel.");
      }

      setPreview(data);
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan saat memproses file");
    } finally {
      setLoading(false);
    }
  }

  function toggleItemType(index: number) {
    if (!preview) return;
    const updated = [...preview.items];
    const current = updated[index].itemType;
    updated[index].itemType = current === "GOODS" ? "SERVICE" : "GOODS";
    setPreview({ ...preview, items: updated });
  }

  async function handleDirectSave() {
    if (!preview) return;
    setSaving(true);
    setError(null);

    try {
      // Build payload for commit-po-batch
      const payload = {
        pos: [
          {
            poNumber: preview.poNumber,
            poDate: preview.poDate,
            supplierName: preview.supplierName,
            matchedSupplierId: preview.matchedSupplierId,
            matchedWarehouseId: preview.matchedWarehouseId,
            warehouseName: preview.warehouseName,
            department: preview.department,
            purposeProject: preview.purposeProject,
            expectedDelivery: preview.expectedDelivery,
            deliveryDateType: preview.deliveryDateType,
            notes: preview.notes,
            items: preview.items.map((it) => ({
              description: it.description,
              qty: it.qty,
              unit: it.unit,
              unitPrice: it.unitPrice,
              matchedItemId: it.itemId,
              itemStatus: it.isMatched ? "EXISTING" : "NEW_AUTO_CREATE",
              suggestedItemCode: it.partNo || `PART-${Date.now()}`,
              suggestedItemName: it.description,
            })),
          },
        ],
      };

      const res = await fetch("/api/commit-po-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Gagal menyimpan PO ke database.");
      }

      setSuccessMsg(`PO ${preview.poNumber} berhasil disimpan sebagai Draft!`);
      setTimeout(() => {
        handleClose();
        router.refresh();
      }, 1500);
    } catch (err: any) {
      setError(err.message || "Gagal menyimpan PO");
    } finally {
      setSaving(false);
    }
  }

  function handleOpenInForm() {
    if (!preview) return;
    // Store preview data in sessionStorage so PoForm can pick it up
    sessionStorage.setItem("imported_po_data", JSON.stringify(preview));
    router.push("/purchasing/purchase-orders/new?source=excel_import");
    handleClose();
  }

  const totalAmount = preview
    ? preview.items.reduce((sum, it) => sum + (it.amount || it.qty * it.unitPrice), 0)
    : 0;

  return (
    <>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 rounded-xl shadow-xs transition-colors cursor-pointer"
      >
        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
        Upload PO Excel (Smart)
      </button>

      {/* Modal Backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Smart PO Excel Importer
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mendukung seluruh format Excel PO supplier secara otomatis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {error && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Error: </span>
                    {error}
                  </div>
                </div>
              )}

              {successMsg && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold">{successMsg}</span>
                </div>
              )}

              {/* Step 1: Upload Dropzone (if no preview yet) */}
              {!preview && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                    loading
                      ? "border-emerald-300 bg-emerald-50/50 pointer-events-none"
                      : "border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileProcess(f);
                    }}
                  />

                  {loading ? (
                    <div className="flex flex-col items-center justify-center py-4">
                      <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
                      <p className="text-sm font-semibold text-slate-800">
                        Menganalisis Format & Mengekstrak Data PO...
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        AI Smart Parser mendeteksi kolom, nomor part, dan harga otomatis
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-100/70 text-emerald-600 flex items-center justify-center mb-3">
                        <Upload className="w-7 h-7" />
                      </div>
                      <p className="text-sm font-bold text-slate-800">
                        Klik atau Tarik File Excel PO ke Sini
                      </p>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm">
                        File .xlsx atau .xls dari vendor manapun (format tabel, kemasan cat,
                        atau suku cadang)
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Interactive Preview */}
              {preview && (
                <div className="space-y-4">
                  {/* Document Summary Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-xs">
                    <div>
                      <span className="text-slate-400 block mb-0.5">Nomor PO:</span>
                      <span className="font-bold text-slate-900 text-sm">
                        {preview.poNumber || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Supplier:</span>
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-slate-500" />
                        <span className="font-semibold text-slate-800">
                          {preview.supplierName || "Tidak Diketahui"}
                        </span>
                        {preview.matchedSupplierId ? (
                          <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-700 font-semibold rounded">
                            Terdaftar
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-700 font-semibold rounded">
                            Baru
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Notes: Use by Dept:</span>
                      <span className="font-semibold text-slate-800">
                        {preview.department || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Delivery / Finish:</span>
                      <span className="font-semibold text-slate-800">
                        {preview.expectedDelivery
                          ? `${preview.expectedDelivery} (${preview.deliveryDateType || "DATE"})`
                          : "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Purpose / Project:</span>
                      <span className="font-semibold text-slate-800">
                        {preview.purposeProject || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Quotation / Remarks:</span>
                      <span className="font-semibold text-slate-800 truncate block" title={preview.notes || ""}>
                        {preview.notes || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block mb-0.5">Lokasi Tujuan (Gudang):</span>
                      <span className="font-semibold text-emerald-700 font-medium">
                        {preview.warehouseName || "-"}
                      </span>
                      {preview.destinationArea && (
                        <span className="block text-[10px] text-slate-500 mt-0.5 truncate" title={preview.destinationArea}>
                          Area: {preview.destinationArea}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Items List Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="bg-slate-100/70 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Boxes className="w-4 h-4 text-slate-600" />
                        <span className="text-xs font-bold text-slate-800">
                          Daftar Item PO ({preview.items.length} item)
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Klik tombol jenis item untuk mengubah Barang / Jasa
                      </span>
                    </div>

                    <div className="overflow-x-auto max-h-[300px]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2 text-center w-10">No</th>
                            <th className="px-3 py-2">Part No / Kode</th>
                            <th className="px-3 py-2">Deskripsi Barang / Jasa</th>
                            <th className="px-3 py-2 text-center">Jenis Item</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2">Satuan</th>
                            <th className="px-3 py-2 text-right">Harga Satuan</th>
                            <th className="px-3 py-2 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {preview.items.map((it, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="px-3 py-2.5 text-center text-slate-400 font-medium">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-slate-700 font-medium">
                                {it.partNo || "-"}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-900">
                                  {it.description}
                                </div>
                                {it.isMatched ? (
                                  <div className="text-[10px] text-emerald-600 flex items-center gap-1 mt-0.5">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Master: {it.matchedItemName} ({it.matchedItemCode})
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-amber-600 flex items-center gap-1 mt-0.5">
                                    <AlertCircle className="w-3 h-3" />
                                    Item Baru (Custom)
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleItemType(idx)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                                    it.itemType === "GOODS"
                                      ? "bg-blue-100 text-blue-700 hover:bg-blue-200"
                                      : "bg-purple-100 text-purple-700 hover:bg-purple-200"
                                  }`}
                                  title="Klik untuk mengubah jenis antara Barang dan Jasa"
                                >
                                  {it.itemType === "GOODS" ? (
                                    <>
                                      <Package className="w-3 h-3" />
                                      Barang
                                    </>
                                  ) : (
                                    <>
                                      <Wrench className="w-3 h-3" />
                                      Jasa
                                    </>
                                  )}
                                </button>
                              </td>
                              <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                                {it.qty.toLocaleString("id-ID")}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">{it.unit}</td>
                              <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                                {formatMoney(it.unitPrice)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                                {formatMoney(it.amount || it.qty * it.unitPrice)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50 font-bold text-slate-900 border-t border-slate-200 sticky bottom-0">
                          <tr>
                            <td colSpan={7} className="px-3 py-2.5 text-right">
                              Total Estimasi:
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-emerald-700 text-sm">
                              {formatMoney(totalAmount)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50">
              {preview ? (
                <>
                  <button
                    type="button"
                    onClick={resetState}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                  >
                    Ganti File
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenInForm}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <FileEdit className="w-3.5 h-3.5 text-slate-600" />
                      Buka & Edit di Form PO
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDirectSave}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Menyimpan...
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          Simpan Langsung sebagai Draft
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex justify-end w-full">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

