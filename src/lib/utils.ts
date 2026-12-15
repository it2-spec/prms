import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/auth";

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

export function formatDateOnly(d: Date | string | null | undefined): string {
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(d));
}

export {
  formatMoney,
  formatCompactRupiah,
  resolvePoCurrency,
  formatAccountingNumber,
  formatAccountingInputValue,
  parseAccountingInput,
} from "@/lib/format";
export type { CurrencyInfo } from "@/lib/format";

export function toRomanMonth(month: number): string {
  const romans = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  return romans[Math.max(0, Math.min(11, month - 1))] || "I";
}

export async function nextPoNumber(
  targetDate: Date | string = new Date(),
  client: any = prisma
): Promise<string> {
  const d = new Date(targetDate);
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const year = validDate.getFullYear();
  const month = validDate.getMonth() + 1;
  const romanMonth = toRomanMonth(month);

  // Ambil semua PO untuk menghitung no urut tertinggi pada tahun yang sama
  const pos = await client.purchaseOrder.findMany({
    select: { poNumber: true },
  });

  let maxNum = 0;
  for (const item of pos) {
    if (!item.poNumber) continue;
    const parts = item.poNumber.trim().split("/");
    const lastPart = parts[parts.length - 1]?.trim();
    // Jika tahun pada PO sama dengan target year
    if (lastPart === String(year) || item.poNumber.endsWith(`/${year}`)) {
      const parsed = parseInt(parts[0], 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  // Jika tahun baru (misal 2027), maxNum bernilai 0 sehingga nextSeq menjadi 1
  const nextSeq = maxNum + 1;
  const seqPadded = String(nextSeq).padStart(4, "0");
  return `${seqPadded}/SRI/PUD/${romanMonth}/${year}`;
}

export async function nextNumber(
  model: "purchaseOrder" | "delivery" | "receiving" | "stockOutgoing",
  dateParam?: Date | string | null,
  client: any = prisma
): Promise<string> {
  if (model === "purchaseOrder") {
    return nextPoNumber(dateParam || new Date(), client);
  }

  const prefixMap = {
    delivery: "DLV",
    receiving: "RCV",
    stockOutgoing: "OUT",
  } as const;

  const prefix = prefixMap[model];
  const sliceLen = prefix.length;
  let maxNum = 0;

  if (model === "delivery") {
    const items = await prisma.delivery.findMany({
      select: { deliveryNumber: true },
    });
    for (const item of items) {
      if (item.deliveryNumber?.startsWith(prefix)) {
        const parsed = parseInt(item.deliveryNumber.slice(sliceLen), 10);
        if (!isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  } else if (model === "stockOutgoing") {
    const items = await prisma.stockOutgoing.findMany({
      select: { outgoingNumber: true },
    });
    for (const item of items) {
      if (item.outgoingNumber?.startsWith(prefix)) {
        const parsed = parseInt(item.outgoingNumber.slice(sliceLen), 10);
        if (!isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  } else {
    const items = await prisma.receiving.findMany({
      select: { receivingNumber: true },
    });
    for (const item of items) {
      if (item.receivingNumber?.startsWith(prefix)) {
        const parsed = parseInt(item.receivingNumber.slice(sliceLen), 10);
        if (!isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }

  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(6, "0")}`;
}

export async function writeAuditLog(
  sessionUser: SessionUser,
  action: string,
  entityType: string,
  entityId?: string,
  detail?: string,
) {
  await prisma.auditLog.create({
    data: {
      userId: sessionUser.id,
      action,
      entityType,
      entityId,
      detail,
    },
  });
}

export const PO_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  WAITING_DELIVERY: "Waiting Delivery",
  PARTIALLY_DELIVERED: "Partially Delivered",
  WAITING_RECEIVING: "Waiting Receiving",
  PARTIALLY_RECEIVED: "Partially Received",
  RECEIVED: "Received",
  CLOSED: "Closed",
  REVISED: "Revised",
  CANCELLED: "Cancelled",
};

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  CREATED: "Created",
  SENT: "Sent",
  ARRIVED: "Arrived",
  CANCELLED: "Cancelled",
};

export const RECEIVING_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  VERIFIED: "Verified",
  RECEIVED: "Received",
  CLOSED: "Closed",
};

export const PR_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending Approval",
  APPROVED: "Approved (Ready for PO)",
  REJECTED: "Rejected",
  PARTIAL_PO: "Partially Ordered",
  ORDERED: "Ordered (Awaiting Goods)",
  PARTIAL_RECEIVED: "Partially Received",
  COMPLETED: "Completed (Goods Received)",
  CONVERTED: "Converted to PO",
  CANCELLED: "Cancelled",
};

export const DEPT_CODE_MAP: Record<string, string> = {
  "Molding": "MLD",
  "Painting 1": "PA",
  "Painting 2": "PB",
  "Plating": "PL",
  "PP,QC,QA": "PP",
  "PP": "PP",
  "QC": "QC",
  "QA": "QA",
  "Assembly": "ASSY",
  "PPIC & Logistics": "PPIC",
  "PPIC": "PPIC",
  "Maintenance": "MTC",
  "HR GA": "HRGA",
  "GA / HR": "GA",
};

export function getDeptCode(deptName?: string | null): string {
  if (!deptName) return "GEN";
  const trimmed = deptName.trim();
  if (DEPT_CODE_MAP[trimmed]) return DEPT_CODE_MAP[trimmed];
  const upper = trimmed.toUpperCase();
  if (["MLD", "PA", "PB", "PL", "PP", "QC", "QA", "ASSY", "PPIC", "MTC", "HRGA", "GA"].includes(upper)) {
    return upper;
  }
  return upper.replace(/[^A-Z0-9]/g, "").slice(0, 4) || "GEN";
}

export async function nextPrNumber(
  department?: string | null,
  targetDate: Date | string = new Date()
): Promise<string> {
  const d = new Date(targetDate);
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const year = validDate.getFullYear();
  const deptCode = getDeptCode(department);

  const suffix = `/${deptCode}/${year}`;

  const prs = await prisma.purchaseRequest.findMany({
    where: {
      prNumber: {
        endsWith: suffix,
      },
    },
    select: { prNumber: true },
  });

  let maxNum = 0;
  for (const p of prs) {
    if (!p.prNumber) continue;
    // Format: PR/001/MLD/2026 -> parts: ["PR", "001", "MLD", "2026"]
    const parts = p.prNumber.trim().split("/");
    if (parts.length >= 4 && parts[0] === "PR" && parts[2] === deptCode && parts[3] === String(year)) {
      const parsed = parseInt(parts[1], 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  const nextSeq = maxNum + 1;
  const seqPadded = String(nextSeq).padStart(3, "0");
  return `PR/${seqPadded}/${deptCode}/${year}`;
}


/**
 * Extract clean text from any ExcelJS cell value:
 * - Unwraps richText arrays ({ richText: [...] })
 * - Unwraps hyperlink objects ({ text: "...", hyperlink: "..." })
 * - Unwraps formula results ({ formula: "...", result: "..." })
 * - Formats dates
 * - Prevents literal "[object Object]"
 */
export function extractTextFromCellValue(val: any): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val);

  if (val instanceof Date) {
    return isNaN(val.getTime()) ? "" : val.toISOString().split("T")[0];
  }

  if (typeof val === "object") {
    // 1. Formula with precalculated result
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return extractTextFromCellValue(val.result);
    }
    // 2. RichText: array of { text: string }
    if (Array.isArray(val.richText)) {
      return val.richText
        .map((chunk: any) => (chunk && chunk.text ? String(chunk.text) : ""))
        .join("")
        .trim();
    }
    // 3. Hyperlink: { text: string, hyperlink: string }
    if ("text" in val && val.text) {
      return String(val.text).trim();
    }
    // 4. Shared formula without result or error
    if ("sharedFormula" in val || "error" in val) {
      return "";
    }
  }

  const s = String(val).trim();
  return s === "[object Object]" ? "" : s;
}

/**
 * Clean item description from Excel:
 * - Replaces newlines (\r\n) with a single space
 * - Strips leading prefixes like "Material :", "Item :", "Nama Barang :"
 * - Trims and collapses multiple spaces
 */
export function cleanItemDescription(raw: string): string {
  if (!raw) return "";
  return String(raw)
    .replace(/[\r\n]+/g, " ")
    .replace(/^\s*(?:Material|Item|Nama\s*Barang|Barang|Deskripsi|Descriptions?)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalize item/supplier name for matching:
 * - strips prefixes ("Material :")
 * - removes parentheses (e.g. "(Thinner)" matches "Thinner")
 * - removes punctuation (- _ . , / \ #)
 * - collapse multiple spaces/tabs to single space
 * - lowercase
 */
export function normalizeName(name: string): string {
  if (!name) return "";
  return cleanItemDescription(name)
    .toLowerCase()
    .replace(/[()\[\]{}]/g, " ")
    .replace(/[\-_.,\/\\#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Compose a composite item name from Base Material, Specification/Grade, and Color.
 * E.g.:
 * - Base: "Material : ASA", Spec: "WX9310J \nMade in Korea", Color: "Color : NH-696"
 *   -> "ASA WX9310J NH-696"
 * - Base: "Material : ASA", Spec: "UA1501 \nMade in Thailand", Color: "Color : NH-696"
 *   -> "ASA UA1501 NH-696"
 * - Base: "Material : ABS SR0320K", Spec: "ABS \nMade in Korea", Color: "Color : Light Grey-G42047"
 *   -> "ABS SR0320K Light Grey-G42047"
 * - Base: "PP HX-30", Color: "Color : NH-696"
 *   -> "PP HX-30 NH-696"
 */
export function composeCompositeItemName(
  baseDescription: string,
  rawSpec?: string | null,
  color?: string | null
): string {
  let name = cleanItemDescription(baseDescription);

  if (rawSpec) {
    const specLines = String(rawSpec)
      .split(/[\r\n]+/)
      .map((l) => l.trim())
      .filter((l) => l && !/^\s*(?:Made\s*In|Country\s*Of\s*Origin|Supplier|Vendor|Maker|Source)\b/i.test(l));

    if (specLines.length > 0) {
      const cleanSpec = specLines[0].trim();
      if (
        cleanSpec &&
        !name.toLowerCase().includes(cleanSpec.toLowerCase()) &&
        !cleanSpec.toLowerCase().includes("pail =") &&
        !cleanSpec.toLowerCase().includes("can =") &&
        cleanSpec.length <= 30
      ) {
        name = `${name} ${cleanSpec}`.trim();
      }
    }
  }

  if (color) {
    const cleanColor = String(color).replace(/^\s*Color\s*:\s*/i, "").trim();
    if (cleanColor && !name.toLowerCase().includes(cleanColor.toLowerCase())) {
      name = `${name} ${cleanColor}`.trim();
    }
  }

  return name;
}

export { calculateProgressPercent } from "./progress";
export { normalizeDepartment } from "./format";


