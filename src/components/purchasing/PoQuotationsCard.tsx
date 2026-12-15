"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatAccountingInputValue,
  formatAccountingNumber,
  formatMoney,
  parseAccountingInput,
} from "@/lib/format";

export type SerializedPoQuotation = {
  id: string;
  vendorName: string;
  quotationNumber: string | null;
  totalAmount: number | null;
  currency: string;
  isSelected: boolean;
  notes: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedByName: string | null;
  createdAt: string;
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function normalizeCurrency(code: string | null | undefined): "IDR" | "JPY" | "USD" {
  const upper = (code || "").toUpperCase();
  if (upper === "JPY" || upper === "USD") return upper;
  return "IDR";
}

export default function PoQuotationsCard({
  poId,
  poSupplierName,
  poCurrency,
  poGrandTotal,
  quotations,
  canManage,
  isApprover,
}: {
  poId: string;
  poSupplierName: string;
  poCurrency: string;
  poGrandTotal: number;
  quotations: SerializedPoQuotation[];
  canManage: boolean;
  isApprover: boolean;
}) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [vendorName, setVendorName] = useState("");
  const [quotationNumber, setQuotationNumber] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [isSelected, setIsSelected] = useState(false);
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedPoQuotation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const lowestQuotedAmount = useMemo(() => {
    const priced = quotations
      .map((q) => q.totalAmount)
      .filter((v): v is number => v !== null && v > 0);
    if (priced.length < 2) return null;
    return Math.min(...priced);
  }, [quotations]);

  function resetUploadForm() {
    setVendorName("");
    setQuotationNumber("");
    setTotalAmount("");
    setIsSelected(false);
    setNotes("");
    setFile(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);

    if (!vendorName.trim()) {
      setUploadError("Vendor / supplier name is required.");
      return;
    }
    if (!file) {
      setUploadError("Quotation file (PDF or image) is required.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("Maximum file size is 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("vendorName", vendorName.trim());
      if (quotationNumber.trim()) fd.set("quotationNumber", quotationNumber.trim());
      if (totalAmount.trim() !== "") {
        fd.set("totalAmount", String(parseAccountingInput(totalAmount)));
      }
      fd.set("currency", poCurrency || "IDR");
      fd.set("isSelected", isSelected ? "true" : "false");
      if (notes.trim()) fd.set("notes", notes.trim());

      const res = await fetch(`/api/purchase-orders/${poId}/quotations`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(data?.error || "Failed to upload quotation.");
        setUploading(false);
        return;
      }

      setUploading(false);
      setUploadOpen(false);
      resetUploadForm();
      router.refresh();
    } catch (err: any) {
      setUploadError(err?.message || "Network error while uploading file.");
      setUploading(false);
    }
  }

  async function handleToggleSelected(q: SerializedPoQuotation) {
    if (!canManage || togglingId) return;
    setTogglingId(q.id);
    try {
      const res = await fetch(`/api/purchase-orders/${poId}/quotations/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSelected: !q.isSelected }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(
        `/api/purchase-orders/${poId}/quotations/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data?.error || "Failed to delete quotation.");
        setDeleting(false);
        return;
      }
      setDeleting(false);
      setDeleteTarget(null);
      router.refresh();
    } catch (err: any) {
      setDeleteError(err?.message || "An error occurred while deleting the file.");
      setDeleting(false);
    }
  }

  return (
    <>
      <section className="bg-card text-card-foreground border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="size-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 mt-0.5">
              <Paperclip className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-foreground">
                  Comparative Vendor Quotations
                </h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border text-[11px] font-semibold tabular-nums">
                  {quotations.length} {quotations.length === 1 ? "file" : "files"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Vendor quotation comparisons attached by Purchasing for Manager &amp; Presdir approval review (internal only, hidden from suppliers).
              </p>
            </div>
          </div>

          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                resetUploadForm();
                setUploadOpen(true);
              }}
              className="gap-1.5 h-8 text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Quotation</span>
            </Button>
          )}
        </div>

        {quotations.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-muted-foreground">
            No comparative quotations attached to this PO yet. Click{" "}
            <strong className="text-foreground">Add Quotation</strong> to upload a vendor quote PDF or image.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-[11px] font-semibold text-muted-foreground">
                <tr>
                  <th className="pl-5 pr-3 py-3">Vendor / Supplier</th>
                  <th className="px-3 py-3">Quotation No. &amp; Notes</th>
                  <th className="px-3 py-3 text-right">Quoted Total</th>
                  <th className="px-3 py-3">Document</th>
                  <th className="pr-5 pl-3 py-3 text-right">{isApprover ? "View" : "Action"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {quotations.map((q) => {
                  const previewUrl = `/api/purchase-orders/${poId}/quotations/${q.id}/file`;
                  const downloadUrl = `${previewUrl}?download=1`;
                  const isLowest =
                    lowestQuotedAmount !== null &&
                    q.totalAmount !== null &&
                    q.totalAmount === lowestQuotedAmount;
                  const diffFromLowest =
                    lowestQuotedAmount !== null && q.totalAmount !== null && q.totalAmount > lowestQuotedAmount
                      ? q.totalAmount - lowestQuotedAmount
                      : null;

                  return (
                    <tr
                      key={q.id}
                      className={`transition-colors ${
                        q.isSelected ? "bg-emerald-500/[0.04]" : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="pl-5 pr-3 py-3.5 align-top">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-foreground">{q.vendorName}</span>
                          {q.isSelected ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                              <Star className="w-3 h-3 fill-current" />
                              Selected
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-border bg-muted text-muted-foreground text-[10px] font-medium">
                              Comparator
                            </span>
                          )}
                        </div>
                        {q.uploadedByName && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {`Uploaded by ${q.uploadedByName}`}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <p className="font-mono font-medium text-foreground">
                          {q.quotationNumber || "-"}
                        </p>
                        {q.notes && (
                          <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xs">
                            {q.notes}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top text-right whitespace-nowrap">
                        {q.totalAmount !== null ? (
                          <div className="space-y-0.5">
                            <p className="font-bold text-foreground tabular-nums">
                              {formatMoney(q.totalAmount, normalizeCurrency(q.currency || poCurrency))}
                            </p>
                            {isLowest && (
                              <span className="inline-block text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Lowest quote
                              </span>
                            )}
                            {diffFromLowest !== null && (
                              <span className="inline-block text-[10px] text-muted-foreground tabular-nums">
                                +{formatMoney(diffFromLowest, normalizeCurrency(q.currency || poCurrency))}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <div className="flex items-center gap-2 min-w-0 max-w-[240px]">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate" title={q.fileName}>
                              {q.fileName}
                            </p>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              {formatFileSize(q.fileSize)} ·{" "}
                              {q.mimeType === "application/pdf" ? "PDF" : "Image"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="pr-5 pl-3 py-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <a href={previewUrl} target="_blank" rel="noreferrer">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1 text-xs cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </Button>
                          </a>

                          <a href={downloadUrl}>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              title="Download file"
                              aria-label="Download file"
                              className="cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </Button>
                          </a>

                          {canManage && (
                            <>
                              <Button
                                type="button"
                                variant={q.isSelected ? "secondary" : "outline"}
                                size="icon-sm"
                                disabled={togglingId === q.id}
                                onClick={() => handleToggleSelected(q)}
                                title={
                                  q.isSelected
                                    ? "Unmark Selected Vendor"
                                    : "Mark as Selected Vendor"
                                }
                                aria-label="Mark selected vendor"
                                className="cursor-pointer"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    q.isSelected ? "text-emerald-600 fill-current" : ""
                                  }`}
                                />
                              </Button>

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(q);
                                }}
                                title="Delete quotation"
                                aria-label="Delete quotation"
                                className="text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {quotations.length > 0 && poGrandTotal > 0 && (
          <div className="border-t border-border bg-muted/30 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              PO Total Value (excl. VAT):{" "}
              <strong className="text-foreground tabular-nums">
                {formatMoney(poGrandTotal, normalizeCurrency(poCurrency))}
              </strong>
            </span>
            <span>
              Selected Supplier:{" "}
              <strong className="text-foreground">{poSupplierName}</strong>
            </span>
          </div>
        )}
      </section>

      {/* Upload Quotation Dialog */}
      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!open && !uploading) {
            setUploadOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Comparative Quotation</DialogTitle>
            <DialogDescription>
              Upload a price quote (PDF, JPG, PNG, WEBP, max 10 MB) for comparison during PO approval.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="qt-vendor" className="text-xs font-semibold">
                  Vendor / Supplier Name <span className="text-destructive">*</span>
                </Label>
                <button
                  type="button"
                  onClick={() => setVendorName(poSupplierName)}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Use PO Supplier
                </button>
              </div>
              <Input
                id="qt-vendor"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. PT Comparative Vendor"
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qt-number" className="text-xs font-semibold">
                  Quotation No.
                </Label>
                <Input
                  id="qt-number"
                  value={quotationNumber}
                  onChange={(e) => setQuotationNumber(e.target.value)}
                  placeholder="QT-2026-001"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qt-amount" className="text-xs font-semibold">
                  Quoted Total ({poCurrency})
                </Label>
                <Input
                  id="qt-amount"
                  type="text"
                  inputMode="decimal"
                  value={formatAccountingInputValue(totalAmount)}
                  onChange={(e) =>
                    setTotalAmount(
                      e.target.value.trim() === ""
                        ? ""
                        : String(parseAccountingInput(e.target.value))
                    )
                  }
                  placeholder={`Optional (e.g. ${formatAccountingNumber(1500000, 0)})`}
                  className="h-9 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="qt-file" className="text-xs font-semibold">
                Quotation File (PDF / Image) <span className="text-destructive">*</span>
              </Label>
              <Input
                ref={fileInputRef}
                id="qt-file"
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  setUploadError(null);
                  setFile(e.target.files?.[0] ?? null);
                }}
                className="h-10 py-1.5 text-xs file:mr-2.5 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="qt-notes" className="text-xs font-semibold">
                Notes (Optional)
              </Label>
              <Input
                id="qt-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Lowest price, ready stock, official warranty"
                className="h-9 text-xs"
              />
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <Checkbox
                checked={isSelected}
                onCheckedChange={(checked) => setIsSelected(Boolean(checked))}
              />
              <span className="text-xs font-medium text-foreground">
                Mark as Selected Vendor
              </span>
            </label>

            {uploadError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={uploading} className="gap-1.5 cursor-pointer">
                {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{uploading ? "Uploading..." : "Save Quotation"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete Comparative Quotation?</AlertDialogTitle>
            <AlertDialogDescription>
              The quotation attachment from{" "}
              <strong className="text-foreground">{deleteTarget?.vendorName}</strong> (
              <span className="font-mono">{deleteTarget?.fileName}</span>) will be permanently
              deleted from this PO.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
              {deleteError}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="gap-1.5 cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{deleting ? "Deleting..." : "Yes, Delete"}</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
