import fs from "fs";
import path from "path";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import QRCode from "qrcode";
import { PrintPoButton } from "./PrintPoButton";

export const dynamic = "force-dynamic";

function angkaTerbilang(nilai: number): string {
  const bilangan = [
    "", "Satu", "Dua", "Tiga", "Empat", "Lima",
    "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"
  ];
  const n = Math.floor(Math.abs(nilai));
  if (n < 12) return bilangan[n];
  if (n < 20) return angkaTerbilang(n - 10) + " Belas";
  if (n < 100) return angkaTerbilang(Math.floor(n / 10)) + " Puluh " + angkaTerbilang(n % 10);
  if (n < 200) return "Seratus " + angkaTerbilang(n - 100);
  if (n < 1000) return angkaTerbilang(Math.floor(n / 100)) + " Ratus " + angkaTerbilang(n % 100);
  if (n < 2000) return "Seribu " + angkaTerbilang(n - 1000);
  if (n < 1000000) return angkaTerbilang(Math.floor(n / 1000)) + " Ribu " + angkaTerbilang(n % 1000);
  if (n < 1000000000) return angkaTerbilang(Math.floor(n / 1000000)) + " Juta " + angkaTerbilang(n % 1000000);
  if (n < 1000000000000) return angkaTerbilang(Math.floor(n / 1000000000)) + " Miliar " + angkaTerbilang(n % 1000000000);
  return angkaTerbilang(Math.floor(n / 1000000000000)) + " Triliun " + angkaTerbilang(n % 1000000000000);
}

function formatTerbilang(nilai: number): string {
  if (nilai <= 0) return "Nol Rupiah";
  const hasil = angkaTerbilang(nilai).replace(/\s+/g, " ").trim();
  return `${hasil} Rupiah`;
}

function numberToEnglishWords(num: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen"
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
  ];

  function convertChunk(n: number): string {
    let str = "";
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + " Hundred ";
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 > 0 ? "-" + ones[n % 10] : "");
    } else if (n > 0) {
      str += ones[n];
    }
    return str.trim();
  }

  const n = Math.floor(Math.abs(num));
  if (n === 0) return "Zero";

  const billions = Math.floor(n / 1000000000);
  const millions = Math.floor((n % 1000000000) / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const remainder = n % 1000;

  let result = "";
  if (billions > 0) result += convertChunk(billions) + " Billion ";
  if (millions > 0) result += convertChunk(millions) + " Million ";
  if (thousands > 0) result += convertChunk(thousands) + " Thousand ";
  if (remainder > 0) result += convertChunk(remainder);

  return result.trim();
}

function formatTerbilangEnglish(amount: number, currency: "USD" | "JPY"): string {
  const cleanAmount = currency === "JPY" ? Math.round(amount) : Math.round(amount * 100) / 100;
  const integerPart = Math.floor(cleanAmount);
  const decimalPart = Math.round((cleanAmount - integerPart) * 100);

  const intWords = numberToEnglishWords(integerPart);

  if (currency === "USD") {
    if (decimalPart > 0) {
      const centWords = numberToEnglishWords(decimalPart);
      return `Say: US Dollars ${intWords} and ${centWords} Cents Only`;
    }
    return `Say: US Dollars ${intWords} Only`;
  }

  if (currency === "JPY") {
    if (decimalPart > 0) {
      const centWords = numberToEnglishWords(decimalPart);
      return `Say: Japanese Yen ${intWords} Point ${centWords} Only`;
    }
    return `Say: Japanese Yen ${intWords} Only`;
  }

  return `Say: ${intWords}`;
}

type CurrencyInfo = {
  code: "IDR" | "JPY" | "USD";
  symbol: string;
  isForeign: boolean;
};

function resolvePoCurrency(po: {
  notes?: string | null;
  purposeProject?: string | null;
  supplier?: { name?: string | null; address?: string | null } | null;
  details?: Array<{ unitPrice: any }>;
}): CurrencyInfo {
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

function formatDateEnglish(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));
}

function formatDeliveryScheduleEnglish(
  date: Date | string | null | undefined,
  type?: string | null
): string {
  if (!date) return "-";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "-";
  if (type === "MONTH") {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
    }).format(d);
  }
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function formatQuotationRemark(notes?: string | null): string {
  const cleaned = (notes || "")
    .replace(/([0-9]+[.)\s]*)?price\s*:?\s*as\s+per\s+(?:your\s+)?quotations?\s*(?:no\.?)?\s*[:\-\s]*/gi, " ")
    .replace(/^(?:no\.?\s*[:\s]*|[:\s\-]+)/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || /^[:\-.,\s]+$/.test(cleaned)) {
    return "Price As per Your Quotations";
  }
  return `Price As per Your Quotations : ${cleaned}`;
}

function extractPartAndMfr(d: {
  notes?: string | null;
  unit?: string | null;
  item: { code?: string | null; name?: string | null; description?: string | null };
}): { partNo: string; manufacturer: string; cleanUnit: string } {
  let partNo = "-";
  let manufacturer = "-";
  let cleanUnit = d.unit || "pcs";

  if (cleanUnit && ["Aoyama", "Kantokasei", "Japan", "Co.", "Ltd", "Corp"].some((kw) => cleanUnit.includes(kw))) {
    if (manufacturer === "-") manufacturer = cleanUnit;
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

  if (manufacturer === "-") {
    manufacturer = "Aoyama Japan";
  }

  return { partNo, manufacturer, cleanUnit };
}

function formatCurrencyNumber(amount: number, currCode: "IDR" | "JPY" | "USD" = "IDR"): string {
  if (currCode === "IDR") {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  if (currCode === "JPY") {
    // Yen: jika bilangan bulat atau rounded integer, TIDAK pakai desimal (.00). Contoh: ¥3,966,000 bukan ¥3,966,000.00
    const cleanAmount = Math.round(amount * 10000) / 10000;
    const isWhole = Math.abs(cleanAmount - Math.round(cleanAmount)) < 0.0001;
    if (isWhole) {
      return new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(Math.round(cleanAmount));
    }
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cleanAmount);
  }
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default async function PrintPurchaseOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user, dbUser } = await getSessionUser();
  const isPurchasing = user?.role === "PURCHASING";
  const isSupplier = user?.role === "SUPPLIER" && Boolean(dbUser?.supplierId);
  if (!user || (!isPurchasing && !isSupplier)) redirect("/login");

  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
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
  if (isSupplier && (po.supplierId !== dbUser?.supplierId || po.status === "DRAFT")) {
    notFound();
  }

  const backHref = isSupplier
    ? `/supplier/purchase-orders/${po.id}`
    : `/purchasing/purchase-orders/${po.id}`;

  // QR Code verifikasi di header — untuk verifikasi keabsahan dokumen via sistem PRMS
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const verifyUrl = `${baseUrl}/verify/${po.id}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 100,
    margin: 1,
    color: { dark: "#000000", light: "#ffffff" },
  });

  const curr = resolvePoCurrency(po);
  const subtotal = po.details.reduce((sum, d) => {
    const line = d.qty * Number(d.unitPrice);
    return sum + (curr.code === "JPY" ? Math.round(line) : line);
  }, 0);
  const vatRate = curr.isForeign ? 0 : 0.11; // Impor luar negeri bebas PPN 11% domestik di PO
  const vatAmount = curr.isForeign ? 0 : Math.round(subtotal * vatRate);
  const grandTotal = curr.code === "JPY" ? Math.round(subtotal + vatAmount) : subtotal + vatAmount;
  const terbilangText = curr.code === "IDR"
    ? formatTerbilang(grandTotal)
    : formatTerbilangEnglish(grandTotal, curr.code);

  const hasAnyPackaging = po.details.some((d) => {
    const baseUnit = d.unit || d.item.unit || "pcs";
    const rawPkgUnit = (d.packageUnit || d.item.packageUnit || "").trim();
    const pkgSize = Number(d.item.packageSize ?? 0);
    return Boolean(
      rawPkgUnit &&
      rawPkgUnit.toLowerCase() !== baseUnit.toLowerCase() &&
      (pkgSize > 1 || (d.packageQty !== null && d.packageQty !== undefined && d.packageQty > 0))
    );
  });

  const isToyotaTsusho = Boolean(po.supplier?.name?.toUpperCase().includes("TOYOTA TSUSHO"));
  const isInternalFullSigned = Boolean(po.approvedById && po.approvedL2ById);
  const hasCompanyStamp =
    isInternalFullSigned &&
    fs.existsSync(path.join(process.cwd(), "public", "sri-stamp.png"));

  return (
    <div className="print-outer-container min-h-screen bg-slate-200/80 py-8 print:py-0 print:m-0 print:bg-white text-black font-['Palatino_Linotype',_'Book_Antiqua',_Palatino,_Georgia,_serif]">
      {/* Print Specific CSS to Strictly Enforce Single Page A4 Layout */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          @page {
            size: A4 portrait;
            margin: 5mm 8mm 5mm 8mm;
          }
          *, *::before, *::after {
            box-sizing: border-box !important;
          }
          html, body {
            height: 100% !important;
            max-height: 100% !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          header, aside, footer, nav, [role="navigation"], .print\\:hidden, .no-print {
            display: none !important;
            height: 0 !important;
            visibility: hidden !important;
          }
          main, .print-outer-container {
            margin: 0 !important;
            padding: 0 !important;
            display: block !important;
            width: 100% !important;
            height: 100% !important;
            max-height: 100% !important;
            overflow: hidden !important;
            background: transparent !important;
          }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
            height: 284mm !important;
            min-height: 284mm !important;
            max-height: 284mm !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
        }
      `}} />

      {/* Action Bar (Hidden on Print) */}
      <Suspense fallback={null}>
        <PrintPoButton poId={po.id} backHref={backHref} />
      </Suspense>

      {/* Printable Sheet Container (A4 Portrait Layout - Strictly 1 Page, Signatures Pinned at Bottom) */}
      <div className="print-sheet mx-auto max-w-[210mm] min-h-[297mm] print:min-h-[284mm] print:h-[284mm] print:max-h-[284mm] bg-white shadow-2xl border border-slate-300 p-8 sm:p-10 print:p-0 mt-10 print:mt-0 flex flex-col justify-between text-[11px] print:text-[10px] leading-snug">
        <div>
          {/* Header / Kop Surat Resmi PT. SAKAE RIKEN INDONESIA (Sesuai templatea.xlsx) */}
          <div className="flex items-center justify-between border-b-2 border-black pb-2 print:pb-1">
            {/* Logo Kiri: SR (Sakae Riken) */}
            <div className="shrink-0 w-24 sm:w-28 flex items-center justify-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/sri-logo.png"
                alt="Logo Sakae Riken"
                className="w-20 sm:w-24 h-auto object-contain"
              />
            </div>

            {/* Identitas Perusahaan Tengah (Kop Resmi templatea.xlsx) */}
            <div className="text-center space-y-0.5 px-2 flex-1">
              <h1 className="text-base sm:text-lg font-bold tracking-wider text-black uppercase">
                PT. SAKAE RIKEN INDONESIA
              </h1>
              <p className="text-[10px] print:text-[8.5px] text-gray-800 leading-tight">
                Kawasan Industri Suryacipta
              </p>
              <p className="text-[10px] print:text-[8.5px] text-gray-800 leading-tight">
                Jl. Surya Kencana Kav. I-17 GH &amp; I-M2EF
              </p>
              <p className="text-[10px] print:text-[8.5px] text-gray-800 leading-tight">
                Kutamekar, Ciampel, Karawang, Jawa Barat , Indonesia 41361
              </p>
              <p className="text-[10px] print:text-[8.5px] text-gray-800 leading-tight">
                Phone: +62-267-8610349, Fax: +62-267-8610350
              </p>
            </div>

            {/* Logo Kanan: Sertifikasi URS ISO/TS 16949 */}
            <div className="shrink-0 w-24 sm:w-28 flex items-center justify-end">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/sri-iso.jpg"
                alt="Certified ISO/TS 16949"
                className="w-20 sm:w-24 h-auto object-contain"
              />
            </div>
          </div>

          {/* Judul Dokumen PURCHASE ORDER */}
          <div className="text-center pt-2 pb-1 print:pt-1 print:pb-0.5">
            <h2 className="text-sm sm:text-base font-bold tracking-widest text-black uppercase underline decoration-1 underline-offset-2">
              PURCHASE ORDER
            </h2>

          </div>

          {/* Vendor Information & PO Info (Rows 10-16 in SRI Template) */}
          <div className="grid grid-cols-12 gap-3 pt-3 pb-2 text-[11px]">
            {/* Vendor Info (Col 1-8) */}
            <div className="col-span-8 space-y-1">
              <div className="flex">
                <span className="w-12 font-bold shrink-0">To</span>
                <span className="w-3 shrink-0">:</span>
                <span className="font-bold text-black">{po.supplier.name}</span>
              </div>
              {po.supplier.address && (
                <div className="flex">
                  <span className="w-12 shrink-0"></span>
                  <span className="w-3 shrink-0"></span>
                  <span className="text-gray-800 whitespace-pre-line leading-tight">
                    {po.supplier.address}
                  </span>
                </div>
              )}
              {po.supplier.phone && (
                <div className="flex">
                  <span className="w-12 shrink-0"></span>
                  <span className="w-3 shrink-0"></span>
                  <span className="text-gray-800">
                    Phone : {po.supplier.phone}
                    {po.supplier.email ? ` | Email : ${po.supplier.email}` : ""}
                  </span>
                </div>
              )}
              <div className="flex pt-1">
                <span className="w-12 font-bold shrink-0">Attn</span>
                <span className="w-3 shrink-0">:</span>
                <span className="font-medium text-black">
                  {po.supplier.contactPerson || "-"}
                </span>
              </div>
              <div className="flex">
                <span className="w-12 font-bold shrink-0">Date</span>
                <span className="w-3 shrink-0">:</span>
                <span className="font-medium text-black">
                  {formatDateEnglish(po.poDate)}
                </span>
              </div>
            </div>

            {/* PO Info & QR Code (Col 9-12) */}
            <div className="col-span-4 flex flex-col justify-between items-end">
              {/* 2 Kotak PO NO: dan Nomor PO (Center Aligned, Ramping ke Samping) */}
              <div className="border border-black text-center w-[145px] print:w-[135px]">
                <div className="border-b border-black py-0.5 px-1.5 font-bold uppercase tracking-wider text-[11px] print:text-[10px] bg-gray-50/60">
                  PO NO :
                </div>
                <div className="py-0.5 px-1.5 font-bold text-black text-[11px] print:text-[10px] tracking-wide whitespace-nowrap">
                  {po.poNumber}
                  {po.revisionCount > 0 && (
                    <span className="ml-1 text-[9px] print:text-[8.5px] font-bold text-black">
                      REV {String(po.revisionCount).padStart(2, "0")}
                    </span>
                  )}
                </div>
              </div>

              {/* Discreet VELTO Verification QR Code */}
              <div className="flex items-center gap-2 pt-2">
                <div className="text-[9px] text-right text-gray-500 leading-tight">
                  <p className="font-semibold text-black">VELTO VERIFIED</p>
                  <p>Scan Verifikasi</p>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="QR Code Verifikasi PO"
                  width={60}
                  height={60}
                  className="border border-black p-0.5"
                />
              </div>

            </div>
          </div>

          {/* Table Items (Row 18-40 in SRI Excel Template) */}
          <div className="mt-2 print:mt-1">
            <table className="w-full border-collapse border border-black text-[11px] print:text-[9px]">
              <thead>
                <tr className="border-b border-black text-center font-bold bg-gray-50/70">
                  <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-8">NO</th>
                  <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-left">DESCRIPTIONS</th>
                  {isToyotaTsusho ? (
                    <>
                      <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-28 text-center">PART NO.</th>
                      <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-28 text-center">MANUFACTURER</th>
                      <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-16 text-right">QTY</th>
                      <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-12 text-center">UNIT</th>
                    </>
                  ) : (
                    <>
                      <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-28">
                        {hasAnyPackaging ? "PACKAGE" : "SPEC / DESC"}
                      </th>
                      {hasAnyPackaging ? (
                        <>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-12 text-right">QTY</th>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-12 text-center">UNIT</th>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-12 text-right">QTY</th>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-12 text-center">UNIT</th>
                        </>
                      ) : (
                        <>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-16 text-right">QTY</th>
                          <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-14 text-center">UNIT</th>
                        </>
                      )}
                    </>
                  )}
                  <th className="border-r border-black p-1.5 print:py-0.5 print:px-1 w-24 text-right">UNIT PRICE</th>
                  <th className="p-1.5 print:py-0.5 print:px-1 w-28 text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                {po.details.map((d, index) => {
                  const price = Number(d.unitPrice);
                  const lineTotal = curr.code === "JPY" ? Math.round(d.qty * price) : d.qty * price;

                  if (isToyotaTsusho) {
                    const { partNo, manufacturer, cleanUnit } = extractPartAndMfr(d);
                    return (
                      <tr key={d.id} className="border-b border-black/80 hover:bg-slate-50/30">
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top">
                          {index + 1}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 align-top font-semibold text-black">
                          {d.item.name}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top font-mono text-gray-800 whitespace-nowrap">
                          {partNo}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top text-gray-800">
                          {manufacturer}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top font-medium">
                          {d.qty.toLocaleString("id-ID")}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top text-gray-700">
                          {cleanUnit}
                        </td>
                        <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top whitespace-nowrap">
                          {curr.symbol} {formatCurrencyNumber(price, curr.code)}
                        </td>
                        <td className="p-1.5 print:py-0.5 print:px-1 text-right align-top font-semibold whitespace-nowrap">
                          {curr.symbol} {formatCurrencyNumber(lineTotal, curr.code)}
                        </td>
                      </tr>
                    );
                  }

                  const baseUnit = d.unit || d.item.unit || "pcs";
                  const rawPkgUnit = (d.packageUnit || d.item.packageUnit || "").trim();
                  const pkgSize = Number(d.item.packageSize ?? 0);

                  // Hanya hitung & tampilkan kemasan jika memang ada kemasan per pail/can/drum
                  const hasPackaging = Boolean(
                    rawPkgUnit &&
                    rawPkgUnit.toLowerCase() !== baseUnit.toLowerCase() &&
                    (pkgSize > 1 || (d.packageQty !== null && d.packageQty !== undefined && d.packageQty > 0))
                  );

                  let packageText = "-";
                  let pkgQtyDisplay = "-";
                  let pkgUnitDisplay = "-";

                  if (hasPackaging) {
                    const effectivePkgSize = pkgSize > 1
                      ? pkgSize
                      : (d.packageQty && d.qty ? Math.round(d.qty / d.packageQty) : 0);

                    packageText = effectivePkgSize > 0
                      ? `1 ${rawPkgUnit.toLowerCase()} = ${effectivePkgSize} ${baseUnit.toLowerCase()}`
                      : `per ${rawPkgUnit.toLowerCase()}`;

                    const calculatedCount = d.packageQty ?? (pkgSize > 0 ? Math.ceil(d.qty / pkgSize) : null);
                    pkgQtyDisplay = calculatedCount !== null ? calculatedCount.toLocaleString("id-ID") : "-";
                    pkgUnitDisplay = rawPkgUnit;
                  } else if (d.notes) {
                    const specMatch = d.notes.match(/Spec\s*:\s*([^|;\n]+)/i);
                    if (specMatch) {
                      packageText = specMatch[1].trim();
                    }
                  }

                  const originMatch = d.notes?.match(/(Made\s*In\s*[^|;\n]+|Country\s*Of\s*Origin[^|;\n]+)/i);
                  const originDisplay = originMatch ? originMatch[1].trim() : null;

                  return (
                    <tr key={d.id} className="border-b border-black/80 hover:bg-slate-50/30">
                      <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top">
                        {index + 1}
                      </td>
                      <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 align-top">
                        <span className="font-semibold text-black">{d.item.name}</span>
                        {originDisplay && (
                          <span className="text-[10px] print:text-[8.5px] text-gray-700 block italic">
                            {originDisplay}
                          </span>
                        )}
                        {d.item.code && d.item.code !== d.item.name && !d.item.code.startsWith("ITM-AUTO") && (
                          <span className="text-[10px] print:text-[8px] text-gray-600 block">
                            Code: {d.item.code}
                          </span>
                        )}
                      </td>
                      <td
                        className={`border-r border-black p-1.5 print:py-0.5 print:px-1 align-top ${
                          hasAnyPackaging ? "text-center whitespace-nowrap" : "text-left"
                        }`}
                      >
                        {packageText}
                      </td>
                      {hasAnyPackaging ? (
                        <>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top font-medium">
                            {pkgQtyDisplay}
                          </td>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top text-gray-700">
                            {pkgUnitDisplay}
                          </td>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top font-medium">
                            {d.qty.toLocaleString("id-ID")}
                          </td>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top text-gray-700">
                            {baseUnit}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top font-medium">
                            {d.qty.toLocaleString("id-ID")}
                          </td>
                          <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-center align-top text-gray-700">
                            {baseUnit}
                          </td>
                        </>
                      )}
                      <td className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right align-top whitespace-nowrap">
                        {curr.symbol} {formatCurrencyNumber(price, curr.code)}
                      </td>
                      <td className="p-1.5 print:py-0.5 print:px-1 text-right align-top font-semibold whitespace-nowrap">
                        {curr.symbol} {formatCurrencyNumber(lineTotal, curr.code)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* Table Subtotals (Rows 41-43 in SRI Template) */}
              <tfoot>
                <tr className="border-t-2 border-black">
                  <td colSpan={isToyotaTsusho ? 4 : (hasAnyPackaging ? 5 : 3)} rowSpan={3} className="border-r border-black p-1.5 print:p-1 align-top text-[10px] print:text-[8.5px]">
                    <div className="space-y-0.5 text-gray-800">
                      <div className="flex items-start">
                        <span className="font-bold w-12 shrink-0">Notes :</span>
                        <div className="space-y-0.5 flex-1">
                          <div className="flex">
                            <span className="w-24 shrink-0 font-medium">Use by Dept.</span>
                            <span className="font-semibold text-black">
                              : {po.department || po.warehouse?.name || "Painting Plant 2"}
                            </span>
                          </div>
                          <div className="flex">
                            <span className="w-24 shrink-0 font-medium">Usage for</span>
                            <span className="font-medium text-black">
                              : {po.purposeProject || "-"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td colSpan={2} className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right font-bold uppercase tracking-wider text-[10px] print:text-[8.5px] bg-gray-50/50">
                    SUB TOTAL
                  </td>
                  <td colSpan={2} className="p-1.5 print:py-0.5 print:px-1 text-right font-bold whitespace-nowrap">
                    {curr.symbol} {formatCurrencyNumber(subtotal, curr.code)}
                  </td>
                </tr>
                <tr className="border-t border-black">
                  <td colSpan={2} className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right font-bold uppercase tracking-wider text-[10px] print:text-[8.5px] bg-gray-50/50">
                    {curr.isForeign ? "VAT (0% / IMPORT)" : "VAT (11%)"}
                  </td>
                  <td colSpan={2} className="p-1.5 print:py-0.5 print:px-1 text-right font-semibold whitespace-nowrap">
                    {curr.isForeign ? "-" : `${curr.symbol} ${formatCurrencyNumber(vatAmount, curr.code)}`}
                  </td>
                </tr>
                <tr className="border-t-2 border-black bg-gray-50/80">
                  <td colSpan={2} className="border-r border-black p-1.5 print:py-0.5 print:px-1 text-right font-bold uppercase tracking-wider text-[11px] print:text-[9px]">
                    TOTAL
                  </td>
                  <td colSpan={2} className="p-1.5 print:py-0.5 print:px-1 text-right font-bold text-[12px] print:text-[10px] whitespace-nowrap">
                    {curr.symbol} {formatCurrencyNumber(grandTotal, curr.code)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Terbilang Section */}
          <div className="mt-1.5 print:mt-1 py-0.5 px-2 border border-black/60 bg-gray-50/40 text-[10px] print:text-[8.5px] flex items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-gray-700 shrink-0">
              {curr.isForeign ? "Say / In Words :" : "Terbilang :"}
            </span>
            <span className="font-semibold italic text-black">
              # {terbilangText} #
            </span>
          </div>

          {/* REMARKS Section (Rows 45-60 in SRI Template) */}
          <div className="mt-2.5 print:mt-1 text-[10px] print:text-[8.5px] text-gray-900 leading-tight space-y-0.5">
            <p className="font-bold uppercase tracking-wide text-black text-[10.5px] print:text-[9px] mb-0.5">
              REMARKS:
            </p>
            <div className="space-y-0.5">
              {(() => {
                const remarks: React.ReactNode[] = [];

                // 1. Price As per Your Quotations (selalu menjadi point 1, tidak double)
                remarks.push(<span>{formatQuotationRemark(po.notes)}</span>);

                remarks.push(
                  <span>Please notify us immediately if you are unable to ship as specified.</span>
                );

                remarks.push(
                  <span>After receipt this Purchase Order, please give sign &amp; stamp as the confirmation, after finish please return back by email or fax.</span>
                );

                remarks.push(
                  <span>After Three days of receipt Purchase Order and without your confirmation, we will assume that all data contained in the PO has been agreed and accepted by your company. We will not tolerate any delays and shortage part of delivery.</span>
                );

                remarks.push(
                  <div className="space-y-0.5">
                    <p>
                      Delivery/Finish (Optional){" "}
                      <strong className="text-black">
                        {formatDeliveryScheduleEnglish(
                          po.expectedDelivery || po.poDate,
                          po.deliveryDateType
                        )}
                      </strong>{" "}
                      to : <strong className="text-black">PT. SAKAE RIKEN INDONESIA ({po.warehouse?.name ?? "Painting Plant Area"})</strong>
                    </p>
                    <p className="text-gray-700">
                      Kawasan Industri Suryacipta, Jl. Surya Kencana Kav. I-17 GH &amp; I-M2EF, Kutamekar, Ciampel, Karawang, Jawa Barat 41361
                    </p>
                  </div>
                );

                remarks.push(
                  <span>Maximum receiving of goods or delivery to SRI Warehouse is 15.00 pm everyday (unless urgent orders).</span>
                );

                remarks.push(
                  <div className="space-y-0.5">
                    <p className="font-bold">Term of Payment :</p>
                    <p className="pl-2">
                      1. Invoice received between date 1st - 15th, will be paid on 15th next month
                    </p>
                    <p className="pl-2">
                      2. Invoice received between date 16th - 30th will be paid on 30th next month
                    </p>
                  </div>
                );

                remarks.push(
                  <span>
                    Please attach Copy of PO after sign confirmation, Original DO, Original Faktur Pajak, Copy of Surat Pemberian No. Seri Faktur Pajak when Supplier/Subcont will submit the Invoice.
                  </span>
                );

                return remarks.map((content, idx) => (
                  <div key={idx} className="flex items-start gap-1">
                    <span className="font-bold shrink-0 w-3.5">{idx + 1}.</span>
                    <div className="flex-1">{content}</div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>

        {/* Bottom Section: Signatures & Document Code (Rows 63-69 in SRI Template) */}
        <div className="mt-3 print:mt-1 pt-1 print:pt-0 break-inside-avoid">
          {/* 4-Box Signatures Table - Presisi Kotak Proporsional dengan Header Supplier Ter-merge */}
          <div className="flex justify-end">
            <div className="relative w-[380px] print:w-[340px]">
              <table className="w-full border-collapse border border-black text-center text-[10px] print:text-[8.5px]">
                <thead>
                  <tr className="border-b border-black font-bold">
                    <th colSpan={3} className="border-r border-black py-1 print:py-0.5 tracking-wider uppercase bg-gray-50/60">
                      PT. SAKAE RIKEN INDONESIA
                    </th>
                    <th rowSpan={2} className="py-1 print:py-0.5 tracking-wider uppercase bg-gray-50/60 font-bold align-middle w-1/4">
                      Supplier
                    </th>
                  </tr>
                  <tr className="border-b border-black font-semibold">
                    <th className="border-r border-black py-1 print:py-0.5 w-1/4">Prepared</th>
                    <th className="border-r border-black py-1 print:py-0.5 w-1/4">Checked</th>
                    <th className="border-r border-black py-1 print:py-0.5 w-1/4">Approved</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Signature Area: Prepared = Creator TTD, Checked = L1 Manager TTD, Approved = L2 Presdir TTD */}
                  <tr className="h-18 sm:h-20 print:h-16 border-b border-black">
                    {/* Prepared: Staff Purchasing */}
                    <td className="border-r border-black align-bottom px-1 pt-1 pb-0.5">
                      {po.createdBy?.signatureImage ? (
                        <div className="flex flex-col items-center justify-end">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={po.createdBy.signatureImage}
                            alt={`TTD ${po.createdBy.name}`}
                            className="max-h-12 sm:max-h-14 print:max-h-10 max-w-[90%] object-contain mx-auto"
                          />
                        </div>
                      ) : <>&nbsp;</>}
                    </td>
                    {/* Checked: L1 Manager Purchasing */}
                    <td className="border-r border-black align-bottom px-1 pt-1 pb-0.5">
                      {po.approvedById && po.approvedBy?.signatureImage ? (
                        <div className="flex flex-col items-center justify-end">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={po.approvedBy.signatureImage}
                            alt={`TTD ${po.approvedBy.name}`}
                            className="max-h-12 sm:max-h-14 print:max-h-10 max-w-[90%] object-contain mx-auto"
                          />
                          {po.approvedAt && (
                            <span className="text-[7px] print:text-[6px] text-gray-500 leading-none mt-0.5 block">
                              {new Intl.DateTimeFormat("id-ID", { dateStyle: "short" }).format(new Date(po.approvedAt))}
                            </span>
                          )}
                        </div>
                      ) : <>&nbsp;</>}
                    </td>
                    {/* Approved: L2 Presdir */}
                    <td className="border-r border-black align-bottom px-1 pt-1 pb-0.5">
                      {po.approvedL2ById && po.approvedL2By?.signatureImage ? (
                        <div className="flex flex-col items-center justify-end">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={po.approvedL2By.signatureImage}
                            alt={`TTD ${po.approvedL2By.name}`}
                            className="max-h-12 sm:max-h-14 print:max-h-10 max-w-[90%] object-contain mx-auto"
                          />
                          {po.approvedL2At && (
                            <span className="text-[7px] print:text-[6px] text-gray-500 leading-none mt-0.5 block">
                              {new Intl.DateTimeFormat("id-ID", { dateStyle: "short" }).format(new Date(po.approvedL2At))}
                            </span>
                          )}
                        </div>
                      ) : <>&nbsp;</>}
                    </td>
                    {/* Supplier */}
                    <td className="relative align-bottom px-1 pt-1 pb-0.5">
                      {po.supplierAcceptedStamp && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={po.supplierAcceptedStamp}
                          alt="Cap Supplier"
                          className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 print:w-11 print:h-11 object-contain opacity-85 mix-blend-multiply"
                        />
                      )}
                      {po.supplierAcceptedSignature ? (
                        <div className="relative z-10 flex flex-col items-center justify-end">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={po.supplierAcceptedSignature}
                            alt="TTD Supplier"
                            className="max-h-12 sm:max-h-14 print:max-h-10 max-w-[90%] object-contain mx-auto"
                          />
                          {po.supplierAcceptedAt && (
                            <span className="text-[7px] print:text-[6px] text-gray-500 leading-none mt-0.5 block">
                              {new Intl.DateTimeFormat("id-ID", { dateStyle: "short" }).format(new Date(po.supplierAcceptedAt))}
                            </span>
                          )}
                        </div>
                      ) : <>&nbsp;</>}
                    </td>
                  </tr>
                  {/* Names Footer */}
                  <tr className="font-bold">
                    <td className="border-r border-black py-1 print:py-0.5 px-1 truncate">
                      {po.createdBy?.name || "Rizaldy. F"}
                    </td>
                    <td className="border-r border-black py-1 print:py-0.5 px-1 truncate">
                      {po.approvedById && po.approvedBy?.name ? po.approvedBy.name : "( ........................ )"}
                    </td>
                    <td className="border-r border-black py-1 print:py-0.5 px-1 truncate">
                      {po.approvedL2ById && po.approvedL2By?.name ? po.approvedL2By.name : "( ........................ )"}
                    </td>
                    <td className="py-1 print:py-0.5 px-1 truncate">
                      {po.supplierAcceptedByName ? po.supplierAcceptedByName : <>&nbsp;</>}
                    </td>
                  </tr>
                </tbody>
              </table>
              {hasCompanyStamp && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src="/sri-stamp.png"
                  alt="Cap Perusahaan PT. Sakae Riken Indonesia"
                  className="pointer-events-none select-none absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 w-20 h-20 print:w-16 print:h-16 object-contain opacity-85 mix-blend-multiply z-10"
                />
              )}
            </div>
          </div>

          {/* Official Document Form Reference (FO/SPD/028, REV.00) */}
          <div className="flex items-center justify-between text-[9px] print:text-[8px] text-gray-500 pt-1.5 print:pt-0.5 font-mono">
            <span>VELTO - Procurement &amp; Receiving Management System</span>
            <span className="font-bold text-black">FO/SPD/028, REV.00</span>
          </div>
        </div>
      </div>
    </div>
  );
}


