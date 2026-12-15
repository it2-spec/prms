import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";
import { ShieldCheck, ShieldAlert, ShieldX, FileText, User, CalendarCheck, Building2, Package } from "lucide-react";

export const dynamic = "force-dynamic";

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatDateID(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatDateShort(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));
}

function resolvePoCurrency(po: {
  notes?: string | null;
  purposeProject?: string | null;
  supplier?: { name?: string | null; address?: string | null } | null;
  details?: Array<{ unitPrice: any }>;
}): { code: "IDR" | "JPY" | "USD"; symbol: string; isForeign: boolean } {
  const suppName = (po.supplier?.name || "").toUpperCase();
  const suppAddr = (po.supplier?.address || "").toUpperCase();

  // Transaksi dengan SAKAE RIKEN KOGYO CO., LTD pasti JPY (Yen Jepang)
  if (suppName.includes("SAKAE RIKEN")) {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }

  // Toyota Tsusho Corporation (Japan)
  if (
    (suppName.includes("TOYOTA TSUSHO") && !suppName.includes("INDONESIA")) ||
    (suppAddr.includes("JAPAN") && !suppName.includes("INDONESIA"))
  ) {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }

  const notesUpper = `${po.notes || ""} ${po.purposeProject || ""}`.toUpperCase();
  if (notesUpper.includes("USD") || notesUpper.includes("US DOLLAR") || notesUpper.includes("$")) {
    return { code: "USD", symbol: "$", isForeign: true };
  }
  if (notesUpper.includes("JPY") || notesUpper.includes("YEN") || notesUpper.includes("¥")) {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }

  return { code: "IDR", symbol: "Rp", isForeign: false };
}

function formatMoney(n: number, currencyCode: "IDR" | "JPY" | "USD" = "IDR"): string {
  if (currencyCode === "IDR") {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(n);
  }
  if (currencyCode === "JPY") {
    const cleanAmount = Math.round(n * 10000) / 10000;
    const isWhole = Math.abs(cleanAmount - Math.round(cleanAmount)) < 0.0001;
    if (isWhole) {
      return `¥ ${new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(Math.round(cleanAmount))}`;
    }
    return `¥ ${new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cleanAmount)}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

function formatDeliverySchedule(date: Date | string | null | undefined, type?: string | null): string {
  if (!date) return "-";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "-";
  if (type === "MONTH") {
    return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(d);
  }
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(d);
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default async function VerifyPoPage({
  params,
}: {
  params: Promise<{ poId: string }>;
}) {
  const { poId } = await params;

  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: {
      supplier: true,
      warehouse: true,
      createdBy: true,
      approvedBy: true,
      approvedL2By: true,
      details: {
        include: { item: true },
        orderBy: { item: { name: "asc" } },
      },
    },
  });

  if (!po) notFound();

  const curr = resolvePoCurrency(po);
  const totalValue = po.details.reduce((s, d) => s + d.qty * Number(d.unitPrice), 0);
  const displayTotalValue = curr.code === "JPY" ? Math.round(totalValue) : totalValue;

  // Verifikasi integritas hash — dibuat saat L2 (Presdir) approve
  let hashStatus: "verified" | "tampered" | "not_approved" = "not_approved";
  if (po.approvedL2ById && po.verificationHash) {
    const expectedPayload = [
      po.id, po.poNumber, po.supplierId, po.createdById,
      po.poDate.toISOString(), totalValue.toString(),
    ].join("|");
    const expectedHash = crypto.createHash("sha256").update(expectedPayload).digest("hex");
    hashStatus = expectedHash === po.verificationHash ? "verified" : "tampered";
  } else if (po.approvedById && !po.approvedL2ById) {
    // L1 sudah, L2 belum
    hashStatus = "not_approved";
  }

  const isVerified = hashStatus === "verified";
  const isTampered = hashStatus === "tampered";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 py-8 px-4">
      {/* Verification Status Banner */}
      <div className="max-w-4xl mx-auto mb-6">
        {isVerified && (
          <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-4 shadow-sm">
            <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />
            <div>
              <p className="font-bold text-emerald-800 text-base">✅ STATUS: OFFICIAL &amp; SYSTEM-VERIFIED DOCUMENT</p>
              <p className="text-emerald-700 text-sm mt-0.5">
                This document has been fully verified by VELTO — approved by Manager &amp; President Director. SHA-256 hash matches.
              </p>
            </div>
          </div>
        )}
        {isTampered && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-5 py-4 shadow-sm">
            <ShieldX className="w-8 h-8 text-red-600 shrink-0" />
            <div>
              <p className="font-bold text-red-800 text-base">⚠️ WARNING: INVALID DOCUMENT INTEGRITY</p>
              <p className="text-red-700 text-sm mt-0.5">Document data does not match the stored hash. The document may have been modified.</p>
            </div>
          </div>
        )}
        {hashStatus === "not_approved" && !po.approvedById && (
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 shadow-sm">
            <ShieldAlert className="w-8 h-8 text-amber-600 shrink-0" />
            <div>
              <p className="font-bold text-amber-800 text-base">⏳ DOCUMENT NOT YET APPROVED</p>
              <p className="text-amber-700 text-sm mt-0.5">This PO has not received any approval yet.</p>
            </div>
          </div>
        )}
        {po.approvedById && !po.approvedL2ById && (
          <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 shadow-sm">
            <ShieldAlert className="w-8 h-8 text-blue-600 shrink-0" />
            <div>
              <p className="font-bold text-blue-800 text-base">🔵 AWAITING PRESIDENT DIRECTOR APPROVAL (L2)</p>
              <p className="text-blue-700 text-sm mt-0.5">Approved by Purchasing Manager. Waiting for final approval from President Director.</p>
            </div>
          </div>
        )}
      </div>

      {/* Document Card */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header Dokumen */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-700 text-white px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileText className="w-6 h-6 text-slate-300" />
            <div>
              <h1 className="text-lg font-bold tracking-wide">PURCHASE ORDER</h1>
              <p className="text-slate-400 text-sm font-mono">{po.poNumber}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-slate-400 text-xs">PT. SAKAE RIKEN INDONESIA</p>
            <p className="text-slate-300 text-xs mt-0.5">VELTO Verification Portal</p>
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {/* Kolom Kiri */}
          <div className="p-6 space-y-4">
            {/* Pembuat PO */}
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                <User className="w-4.5 h-4.5 text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Created By</p>
                <p className="text-slate-900 font-semibold">{po.createdBy.name}</p>
                <p className="text-xs text-slate-500">Purchasing · {formatDateID(po.poDate)}</p>
              </div>
            </div>

            {/* Approver L1: Manager */}
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${po.approvedById ? "bg-amber-50" : "bg-slate-50"}`}>
                <ShieldCheck className={`w-4.5 h-4.5 ${po.approvedById ? "text-amber-600" : "text-slate-400"}`} />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">L1 — Purchasing Manager</p>
                {po.approvedBy && po.approvedAt ? (
                  <>
                    <p className="text-slate-900 font-semibold">{po.approvedBy.name}</p>
                    <p className="text-xs text-slate-500">{formatDateID(po.approvedAt)}</p>
                  </>
                ) : <p className="text-slate-400 text-sm italic">Not yet approved</p>}
              </div>
            </div>

            {/* Approver L2: Presdir */}
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isVerified ? "bg-emerald-50" : "bg-slate-50"}`}>
                <ShieldCheck className={`w-4.5 h-4.5 ${isVerified ? "text-emerald-600" : "text-slate-400"}`} />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">L2 — President Director</p>
                {po.approvedL2By && po.approvedL2At ? (
                  <>
                    <p className="text-slate-900 font-semibold">{po.approvedL2By.name}</p>
                    <p className="text-xs text-slate-500">{formatDateID(po.approvedL2At)}</p>
                  </>
                ) : <p className="text-slate-400 text-sm italic">Pending approval</p>}
              </div>
            </div>

            {/* Tujuan / Purpose */}
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-violet-50 flex items-center justify-center shrink-0">
                <Building2 className="w-4.5 h-4.5 text-violet-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Purpose / Usage</p>
                <p className="text-slate-900 font-semibold">{po.purposeProject || "-"}</p>
                <p className="text-xs text-slate-500">Dept: {po.department || po.warehouse?.name || "-"}</p>
              </div>
            </div>

            {/* Jadwal Pengiriman */}
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-4.5 h-4.5 text-orange-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Delivery Schedule</p>
                <p className="text-slate-900 font-semibold">
                  {formatDeliverySchedule(po.expectedDelivery, po.deliveryDateType)}
                </p>
                <p className="text-xs text-slate-500">to {po.warehouse?.name ?? "SRI Warehouse"}</p>
              </div>
            </div>
          </div>

          {/* Kolom Kanan */}
          <div className="p-6 space-y-4">
            {/* Supplier */}
            <div>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">Supplier</p>
              <p className="text-slate-900 font-bold text-base">{po.supplier.name}</p>
              {po.supplier.address && <p className="text-xs text-slate-500 mt-0.5">{po.supplier.address}</p>}
              {po.supplier.contactPerson && (
                <p className="text-xs text-slate-500">Attn: {po.supplier.contactPerson}</p>
              )}
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">PO Date</span>
                <span className="font-medium text-slate-800">{formatDateShort(po.poDate)}</span>
              </div>
              {po.notes && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Quotation</span>
                  <span className="font-medium text-slate-800 text-right max-w-[200px] text-xs">{po.notes}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Total Value</span>
                <span className="font-bold text-slate-900">{formatMoney(displayTotalValue, curr.code)}</span>
              </div>
            </div>

            {/* Hash Verification */}
            {po.verificationHash && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Verification Hash (SHA-256)</p>
                <p className={`text-xs font-mono break-all leading-relaxed ${isVerified ? "text-emerald-600" : "text-red-500"}`}>
                  {po.verificationHash}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Tabel Item */}
        <div className="border-t border-slate-100">
          <div className="px-6 py-3 bg-slate-50 flex items-center gap-2 border-b border-slate-100">
            <Package className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-700">Item List ({po.details.length} items)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 uppercase tracking-wider border-b border-slate-100">
                  <th className="px-6 py-3 text-left font-medium">Item</th>
                  {po.supplier?.name?.toUpperCase().includes("TOYOTA TSUSHO") ? (
                    <>
                      <th className="px-4 py-3 text-center font-medium">Part No.</th>
                      <th className="px-4 py-3 text-center font-medium">Manufacturer</th>
                    </>
                  ) : (
                    <th className="px-4 py-3 text-right font-medium">Packaging</th>
                  )}
                  <th className="px-4 py-3 text-right font-medium">Qty</th>
                  <th className="px-4 py-3 text-right font-medium">Unit Price</th>
                  <th className="px-6 py-3 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {(() => {
                  const curr = resolvePoCurrency(po);
                  const isToyotaTsusho = Boolean(po.supplier?.name?.toUpperCase().includes("TOYOTA TSUSHO"));
                  return po.details.map((d) => {
                    const price = Number(d.unitPrice);
                    const lineTotal = curr.code === "JPY" ? Math.round(d.qty * price) : d.qty * price;
                    const baseUnit = d.unit || d.item.unit || "pcs";
                    const rawPkgUnit = (d.packageUnit || d.item.packageUnit || "").trim();
                    const pkgSize = Number(d.item.packageSize ?? 0);

                    const hasPackaging = Boolean(
                      rawPkgUnit &&
                      rawPkgUnit.toLowerCase() !== baseUnit.toLowerCase() &&
                      (pkgSize > 1 || (d.packageQty !== null && d.packageQty !== undefined && d.packageQty > 0))
                    );

                    const calculatedCount = hasPackaging
                      ? (d.packageQty ?? (pkgSize > 0 ? Math.ceil(d.qty / pkgSize) : null))
                      : null;

                    let partNo = "-";
                    let manufacturer = "-";
                    let cleanUnit = baseUnit;
                    if (["Aoyama", "Kantokasei", "Japan"].some(kw => cleanUnit.includes(kw))) {
                      manufacturer = cleanUnit;
                      cleanUnit = "pcs";
                    }
                    if (d.notes) {
                      const pMatch = d.notes.match(/Part\s*No\.?\s*:\s*([^|;,\n]+)/i);
                      if (pMatch) partNo = pMatch[1].trim();
                      const mMatch = d.notes.match(/(?:Manufacturer|Maker|Mfr)\s*:\s*([^|;,\n]+)/i);
                      if (mMatch) manufacturer = mMatch[1].trim();
                    }
                    if ((partNo === "-" || !partNo) && d.item.code && !d.item.code.startsWith("ITM-AUTO")) {
                      partNo = d.item.code;
                    }
                    if ((manufacturer === "-" || !manufacturer) && d.item.description) {
                      manufacturer = d.item.description.replace(/^Manufacturer\s*:\s*/i, "").trim();
                    }

                    return (
                      <tr key={d.id} className="hover:bg-slate-50/50">
                        <td className="px-6 py-3">
                          <p className="font-medium text-slate-800">{d.item.name}</p>
                          {d.item.code && d.item.code !== d.item.name && (
                            <p className="text-xs text-slate-400 font-mono">{d.item.code}</p>
                          )}
                        </td>
                        {isToyotaTsusho ? (
                          <>
                            <td className="px-4 py-3 text-center text-slate-700 font-mono text-xs">
                              {partNo}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 text-xs">
                              {manufacturer}
                            </td>
                          </>
                        ) : (
                          <td className="px-4 py-3 text-right text-slate-500 text-xs">
                            {hasPackaging ? (
                              <>
                                <span className="font-medium text-slate-700">{calculatedCount?.toLocaleString("id-ID")} {rawPkgUnit}</span>
                                {pkgSize > 1 && (
                                  <span className="block text-slate-400 text-[11px]">
                                    1 {rawPkgUnit} = {pkgSize} {baseUnit}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right font-medium text-slate-700">
                          {d.qty.toLocaleString("id-ID")} {isToyotaTsusho ? cleanUnit : baseUnit}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {formatMoney(price, curr.code)}
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-slate-800">
                          {formatMoney(lineTotal, curr.code)}
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
              <tfoot>
                {(() => {
                  const curr = resolvePoCurrency(po);
                  return (
                    <tr className="border-t-2 border-slate-200 bg-slate-50">
                      <td colSpan={4} className="px-6 py-3 text-right font-bold text-slate-700 text-sm uppercase tracking-wide">
                        Total PO Value ({curr.code})
                      </td>
                      <td className="px-6 py-3 text-right font-bold text-slate-900 text-base">
                        {formatMoney(displayTotalValue, curr.code)}
                      </td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
        </div>

        {/* Footer Verifikasi */}
        <div className="border-t border-slate-100 px-6 py-4 bg-slate-50 flex items-center justify-between text-xs text-slate-400">
          <span>VELTO · Procurement &amp; Receiving Management System · PT. Sakae Riken Indonesia</span>
          {isVerified && (
            <span className="flex items-center gap-1 text-emerald-600 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified
            </span>
          )}
        </div>
      </div>

      {/* Signature Section */}
      {(po.approvedById || po.approvedL2ById) && (
        <div className="max-w-4xl mx-auto mt-6 bg-white rounded-2xl shadow border border-slate-200 overflow-hidden">
          <div className={`px-6 py-4 border-b ${isVerified ? "bg-emerald-50 border-emerald-100" : "bg-slate-50 border-slate-200"}`}>
            <h2 className={`text-sm font-bold flex items-center gap-2 ${isVerified ? "text-emerald-800" : "text-slate-800"}`}>
              <ShieldCheck className="w-4 h-4" />
              Digital Signature &amp; Approval Audit Trail (2 Levels)
            </h2>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Prepared by */}
              <div className="text-center border border-slate-100 rounded-xl p-4 bg-slate-50/50">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-2">Prepared by</p>
                <div className="h-14 flex items-center justify-center">
                  {po.createdBy.signatureImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={po.createdBy.signatureImage}
                      alt="TTD Prepared"
                      className="max-h-12 max-w-[85%] object-contain mx-auto"
                    />
                  ) : (
                    <div className="w-16 h-px bg-slate-300" />
                  )}
                </div>
                <p className="font-bold text-slate-800 mt-2">{po.createdBy.name}</p>
                <p className="text-xs text-slate-500">Purchasing</p>
                <p className="text-xs text-slate-400 mt-1">{formatDateShort(po.poDate)}</p>
              </div>
              {/* L1: Manager */}
              <div className="text-center border-2 border-amber-200 bg-amber-50 rounded-xl p-4">
                <p className="text-xs text-amber-700 uppercase tracking-wider mb-2 font-semibold">L1 — Manager</p>
                <div className="h-14 flex flex-col items-center justify-center">
                  {po.approvedById && po.approvedBy?.signatureImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={po.approvedBy.signatureImage}
                      alt="TTD Manager"
                      className="max-h-12 max-w-[85%] object-contain mx-auto"
                    />
                  ) : (
                    <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-700 text-xs font-semibold px-3 py-1 rounded-full border border-amber-200">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified
                    </div>
                  )}
                </div>
                <p className="font-bold text-amber-900 mt-2">{po.approvedBy?.name ?? "-"}</p>
                <p className="text-xs text-amber-700">Purchasing Manager</p>
                <p className="text-xs text-amber-600 mt-1">{formatDateID(po.approvedAt)}</p>
              </div>
              {/* L2: Presdir */}
              <div className={`text-center border-2 rounded-xl p-4 ${po.approvedL2ById ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
                <p className={`text-xs uppercase tracking-wider mb-2 font-semibold ${po.approvedL2ById ? "text-emerald-700" : "text-slate-500"}`}>L2 — President Director</p>
                <div className="h-14 flex flex-col items-center justify-center">
                  {po.approvedL2ById && po.approvedL2By?.signatureImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={po.approvedL2By.signatureImage}
                      alt="TTD Presdir"
                      className="max-h-12 max-w-[85%] object-contain mx-auto"
                    />
                  ) : po.approvedL2ById ? (
                    <div className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-700 text-xs font-semibold px-3 py-1 rounded-full border border-emerald-200">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Digitally Verified
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 italic">Pending Approval</span>
                  )}
                </div>
                <p className={`font-bold mt-2 ${po.approvedL2ById ? "text-emerald-900" : "text-slate-400"}`}>{po.approvedL2By?.name || "( ........................ )"}</p>
                <p className="text-xs text-slate-500">President Director</p>
                <p className="text-xs text-slate-400 mt-1">{po.approvedL2At ? formatDateID(po.approvedL2At) : "-"}</p>
              </div>
              {/* Supplier */}
              <div className="text-center border border-slate-100 rounded-xl p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">Supplier</p>
                <div className="h-12 flex items-center justify-center"><div className="w-16 h-px bg-slate-300" /></div>
                <p className="font-bold text-slate-800 mt-2">{po.supplier.contactPerson || po.supplier.name}</p>
                <p className="text-xs text-slate-500">{po.supplier.name}</p>
                <p className="text-xs text-slate-400 mt-1">( ........................... )</p>
              </div>
            </div>
            {/* Trace Info */}
            <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-400 space-y-1">
              <p><span className="font-medium text-slate-500">Purpose:</span> {po.purposeProject || po.department || "-"}</p>
              <p><span className="font-medium text-slate-500">Created:</span> {formatDateID(po.poDate)} by {po.createdBy.name}</p>
              <p><span className="font-medium text-slate-500">L1 — Manager:</span> {po.approvedAt ? formatDateID(po.approvedAt) : "-"} by {po.approvedBy?.name ?? "-"}</p>
              <p><span className="font-medium text-slate-500">L2 — President Director:</span> {po.approvedL2At ? formatDateID(po.approvedL2At) : "-"} by {po.approvedL2By?.name ?? "-"}</p>
              {po.verificationHash && (
                <p className="break-all"><span className="font-medium text-slate-500">Verification Hash:</span> {po.verificationHash}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
