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

export type CurrencyInfo = {
  code: "IDR" | "JPY" | "USD";
  symbol: string;
  isForeign: boolean;
};

export function resolvePoCurrency(po: {
  currency?: string | null;
  notes?: string | null;
  purposeProject?: string | null;
  supplier?: { name?: string | null; address?: string | null; currency?: string | null } | null;
}): CurrencyInfo {
  const explicitPoCurrency = (po.currency || "").toUpperCase();
  const explicitSupCurrency = (po.supplier?.currency || "").toUpperCase();

  if (explicitPoCurrency === "JPY") {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }
  if (explicitPoCurrency === "USD") {
    return { code: "USD", symbol: "$", isForeign: true };
  }
  if (explicitSupCurrency === "JPY") {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }
  if (explicitSupCurrency === "USD") {
    return { code: "USD", symbol: "$", isForeign: true };
  }

  const suppName = (po.supplier?.name || "").toUpperCase();
  const suppAddr = (po.supplier?.address || "").toUpperCase();

  // Fallback untuk data lama sebelum kolom currency diisi
  if (suppName.includes("SAKAE RIKEN")) {
    return { code: "JPY", symbol: "¥", isForeign: true };
  }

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

export function formatAccountingNumber(
  n: number | string | { toString(): string } | null | undefined,
  maxFractionDigits = 2
): string {
  if (n == null || n === "") return "-";
  const num = Number(n);
  if (isNaN(num)) return "-";
  const safe = Math.abs(num) < 1e-9 ? 0 : num;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(safe);
}

export function formatAccountingInputValue(
  raw: number | string | null | undefined
): string {
  if (raw === "" || raw === null || raw === undefined) return "";
  const str = String(raw).trim();
  if (!str) return "";
  const dotIdx = str.indexOf(".");
  const rawInt = dotIdx === -1 ? str : str.slice(0, dotIdx);
  const rawDec = dotIdx === -1 ? undefined : str.slice(dotIdx + 1);
  const intDigits = rawInt.replace(/\D/g, "");
  const normalizedInt = intDigits.replace(/^0+(?=\d)/, "");
  const formattedInt = (normalizedInt || (rawDec !== undefined ? "0" : "")).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    "."
  );
  if (rawDec !== undefined) {
    return `${formattedInt},${rawDec.replace(/\D/g, "")}`;
  }
  return formattedInt;
}

export function parseAccountingInput(displayInput: string): string {
  if (!displayInput) return "";
  const cleaned = displayInput.replace(/\./g, "").replace(/[^0-9,]/g, "");
  if (!cleaned) return "";
  const commaIdx = cleaned.indexOf(",");
  if (commaIdx === -1) {
    return cleaned;
  }
  const intPart = cleaned.slice(0, commaIdx);
  const decPart = cleaned.slice(commaIdx + 1).replace(/,/g, "");
  return `${intPart || "0"}.${decPart}`;
}

export function formatMoney(
  n: number | { toString(): string } | null | undefined,
  currencyCode: "IDR" | "JPY" | "USD" = "IDR"
): string {
  if (n == null) return "-";
  const num = Number(n);
  if (isNaN(num)) return "-";

  const formatted = formatAccountingNumber(num, 2);

  if (currencyCode === "JPY") {
    return `¥ ${formatted}`;
  }

  if (currencyCode === "USD") {
    return `$ ${formatted}`;
  }

  return `Rp ${formatted}`;
}

export function formatCompactRupiah(value: number | null | undefined): string {
  if (value == null || isNaN(Number(value))) return "Rp 0";
  const num = Number(value);
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 1 })} Jt`;
  }
  if (abs >= 1_000) {
    return `Rp ${(num / 1_000).toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} Rb`;
  }
  return `Rp ${num.toLocaleString("id-ID")}`;
}

export function formatCompactCurrency(
  value: number | null | undefined,
  currencyCode: "IDR" | "JPY" | "USD" = "IDR",
): string {
  if (currencyCode === "IDR") return formatCompactRupiah(value);
  const symbol = currencyCode === "JPY" ? "¥ " : "$";
  if (value == null || isNaN(Number(value))) return `${symbol}0`;
  const num = Number(value);
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${symbol}${(num / 1_000_000_000).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}B`;
  }
  if (abs >= 1_000_000) {
    return `${symbol}${(num / 1_000_000).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}M`;
  }
  if (abs >= 1_000) {
    return `${symbol}${(num / 1_000).toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 1 })}K`;
  }
  return `${symbol}${num.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;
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
  CANCELLED: "Dibatalkan (Cancelled)",
};

export const DELIVERY_STATUS_LABEL: Record<string, string> = {
  CREATED: "Created",
  SENT: "Sent",
  ARRIVED: "Arrived",
  CANCELLED: "Dibatalkan",
};

export const RECEIVING_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  VERIFIED: "Verified",
  RECEIVED: "Received",
  CLOSED: "Closed",
};

/**
 * Normalisasi nama departemen ke 10 nama standar Dept:
 * - PA: Painting 1 (termasuk Painting Plant 1, Painting Plan 1, Painting Dept, PNT-1)
 * - PB: Painting 2 (termasuk Painting Plant 2, Painting Plan 2, PNT-2)
 * - MLD: Molding (termasuk Injection Moulding, INJ)
 * - ASSY: Assembly
 * - PP: Production Preparation
 * - QC: Quality Control / QA
 * - MTC: Maintenance (termasuk Engineering, ENG)
 * - PPIC: PPIC & Logistics (termasuk Warehouse, WHS)
 * - GA: HRGA (termasuk General Affair)
 * - PLT: Plating
 */
export function normalizeDepartment(dept?: string | null): string {
  if (!dept) return "-";
  const cleaned = String(dept).replace(/^[:\s]+/, "").trim();
  if (!cleaned || cleaned === "-" || cleaned === ":") return "-";

  const upper = cleaned.toUpperCase().replace(/\s+/g, " ");

  if (
    upper === "PB" ||
    upper === "PNT-2" ||
    upper.includes("PAINTING 2") ||
    upper.includes("PAINTING PLAN 2") ||
    upper.includes("PAINTING PLANT 2") ||
    upper.includes("PLAN 2") ||
    upper.includes("PLANT 2")
  ) {
    return "Painting 2";
  }

  if (
    upper === "PA" ||
    upper === "PNT-1" ||
    upper.includes("PAINTING") ||
    upper.includes("PLAN 1") ||
    upper.includes("PLANT 1")
  ) {
    return "Painting 1";
  }

  if (
    upper === "MLD" ||
    upper === "INJ" ||
    upper.includes("MOLDING") ||
    upper.includes("MOULDING") ||
    upper.includes("INJECTION")
  ) {
    return "Molding";
  }

  if (upper === "PLT" || upper.includes("PLATING")) {
    return "Plating";
  }

  if (upper === "ASSY" || upper.includes("ASSEMBLY")) {
    return "Assembly";
  }

  if (
    upper === "PP" ||
    upper.includes("PRODUCTION PREPARATION") ||
    upper.includes("PROD PREP")
  ) {
    return "Production Preparation";
  }

  if (
    upper === "QC" ||
    upper === "QA" ||
    upper === "QC/QA" ||
    upper === "QC / QA" ||
    upper.includes("QUALITY CONTROL") ||
    upper.includes("QUALITY ASSURANCE")
  ) {
    return "Quality Control / QA";
  }

  if (
    upper === "MTC" ||
    upper === "ENG" ||
    upper.includes("MAINTENANCE") ||
    upper.includes("ENGINEERING")
  ) {
    return "Maintenance";
  }

  if (
    upper === "PPIC" ||
    upper === "WHS" ||
    upper.includes("PPIC") ||
    upper.includes("LOGISTIC") ||
    upper.includes("WAREHOUSE")
  ) {
    return "PPIC & Logistics";
  }

  if (
    upper === "GA" ||
    upper === "HR" ||
    upper.includes("HRGA") ||
    upper.includes("GENERAL AFFAIR")
  ) {
    return "HRGA";
  }

  return cleaned;
}

const CORPORATE_ACRONYM_KEYWORDS = new Set([
  "CORPORATION",
  "CORP",
  "TRADING",
  "GROUP",
  "HOLDINGS",
]);

/**
 * Menghasilkan kode supplier ringkas & rapi dari nama perusahaan:
 * - PT. Shinanoa Indonesia -> Shinanoa
 * - PT. Yahata Fastener Indonesia -> Yahata
 * - PT. Mitsubishi Corporation Indonesia -> MCI
 * - PT. DNT Indonesia -> DNT
 */
export function generateSmartSupplierCode(
  rawName: string,
  usedCodes?: Set<string>,
): string {
  let cleaned = (rawName || "").trim();
  // Hapus prefix badan usaha di awal
  cleaned = cleaned.replace(/^(?:PT|CV|UD|FA|PD|KOPERASI)\.?\s+/i, "");
  // Hapus suffix badan usaha di akhir
  cleaned = cleaned.replace(
    /[,\s]+(?:CO\.?,?\s*LTD\.?|PTE\.?\s*LTD\.?|SDN\.?\s*BHD\.?|TBK\.?|LTD\.?|INC\.?|GMBH)\s*$/i,
    "",
  );
  // Sisakan huruf, angka, dan spasi
  const words = cleaned
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let base = "SUP";
  if (words.length > 0) {
    const first = words[0];
    const isUppercaseAcronym =
      /^[A-Z0-9]{2,5}$/.test(first) && first === first.toUpperCase();
    const hasCorporateKeyword =
      words.length >= 3 &&
      words.some((w) => CORPORATE_ACRONYM_KEYWORDS.has(w.toUpperCase()));

    if (isUppercaseAcronym) {
      base = first.toUpperCase();
    } else if (hasCorporateKeyword) {
      base = words
        .slice(0, 4)
        .map((w) => w[0].toUpperCase())
        .join("");
    } else {
      base = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
    }
  }

  if (!usedCodes) return base;

  let candidate = base;
  let counter = 2;
  while (usedCodes.has(candidate.toUpperCase())) {
    candidate = `${base}${counter}`;
    counter++;
  }
  usedCodes.add(candidate.toUpperCase());
  return candidate;
}

const KNOWN_UPPERCASE_ACRONYMS = new Set([
  "SRI",
  "TMMIN",
  "MMKI",
  "IGP",
  "OKI",
  "AII",
  "JTEKT",
  "ASMO",
  "DENSO",
]);

const ENTITY_SUFFIX_MAP: Record<string, string> = {
  "CO.": "Co.",
  "CO.,": "Co.,",
  LTD: "Ltd.",
  "LTD.": "Ltd.",
  INC: "Inc.",
  "INC.": "Inc.",
  PTE: "Pte.",
  "PTE.": "Pte.",
  TBK: "Tbk.",
  "TBK.": "Tbk.",
  "SDN.": "Sdn.",
  SDN: "Sdn.",
  "BHD.": "Bhd.",
  BHD: "Bhd.",
};

/**
 * Menstandarkan penulisan nama supplier dari huruf kapital semua / inkonsisten:
 * - "CV. PRIMA GRAFIKA" -> "CV. Prima Grafika"
 * - "PT. SHINANOA INDONESIA" -> "PT. Shinanoa Indonesia"
 * - "PT. KCF INDONESIA" -> "PT. KCF Indonesia"
 * - "PT. DNT INDONESIA" -> "PT. DNT Indonesia"
 */
export function formatStandardSupplierName(raw: string): string {
  const cleaned = (raw || "").trim().replace(/\s+/g, " ");
  if (!cleaned) return "";

  const parts = cleaned.split(" ");
  const out: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    const token = parts[i];
    const upper = token.toUpperCase();

    // Prefix badan usaha di awal
    if (i === 0 && /^(PT|CV|UD|FA|PD)\.?$/i.test(token)) {
      out.push(`${upper.replace(/\.$/, "")}.`);
      continue;
    }

    // Suffix badan usaha standar
    if (ENTITY_SUFFIX_MAP[upper]) {
      out.push(ENTITY_SUFFIX_MAP[upper]);
      continue;
    }

    // Jika kata sudah ber-hyphen (misal SUB-ASSY)
    if (token.includes("-")) {
      const subParts = token.split("-").map((seg) => {
        const segUp = seg.toUpperCase();
        if (
          /^[BCDFGHJKLMNPQRSTVWXYZ0-9]{2,5}$/.test(segUp) ||
          KNOWN_UPPERCASE_ACRONYMS.has(segUp)
        ) {
          return segUp;
        }
        return seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : "";
      });
      out.push(subParts.join("-"));
      continue;
    }

    const alphaOnly = upper.replace(/[.,()]/g, "");
    const isConsonantAcronym = /^[BCDFGHJKLMNPQRSTVWXYZ0-9]{2,5}$/.test(alphaOnly);
    if (isConsonantAcronym || KNOWN_UPPERCASE_ACRONYMS.has(alphaOnly)) {
      out.push(upper);
      continue;
    }

    out.push(token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
  }

  return out.join(" ");
}

