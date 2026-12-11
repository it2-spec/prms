import ExcelJS from "exceljs";

export interface ParsedPoItem {
  no: number | string;
  description: string;
  partNo?: string | null;
  specification?: string | null;
  packageSpec?: string | null;
  packageQty?: number | null;
  packageUnit?: string | null;
  qty: number;
  unit?: string | null;
  unitPrice: number;
  amount: number;
  itemType: "GOODS" | "SERVICE";
}

export interface ParsedPoResult {
  poNumber: string;
  poDate: Date | null;
  supplierName: string | null;
  department: string | null;
  project: string | null;
  destinationArea?: string | null;
  expectedDelivery: string | null;
  deliveryDateType: "DATE" | "MONTH" | null;
  deliveryStr: string | null;
  notes: string | null;
  headerRow: number;
  items: ParsedPoItem[];
  detectedColumns: Record<string, number>;
}

function getCellValue(cell: ExcelJS.Cell | null | undefined): any {
  if (!cell || cell.value === null || cell.value === undefined) return null;
  const v = cell.value as any;
  if (typeof v === "object") {
    if (v.result !== undefined) return v.result;
    if (v.text !== undefined) return v.text;
    if (Array.isArray(v.richText)) return v.richText.map((t: any) => t.text).join("");
    if (v instanceof Date) return v;
  }
  return v;
}

function cleanNumber(val: any): number {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val).replace(/,/g, "").trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

export function parseDeliverySchedule(raw: string): { dateStr: string; type: "DATE" | "MONTH" } | null {
  if (!raw) return null;
  // Normalize typos
  const normalized = raw
    .replace(/janruary/i, "january")
    .replace(/peb/i, "feb");

  // Strip prefix like "Delivery / Start (Optional) date" or "Delivery / Finish"
  const cleaned = normalized
    .replace(/delivery\s*(\/|\s)*(finish|start|schedule|optional|partial|order)*\s*(\(optional[^\)]*\))?\s*(date)?\s*:?/i, "")
    .trim();

  const monthNames = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
    "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
  ];

  // Specific day match (e.g., "January, 09th 2026", "January 09, 2026", "09 January 2026")
  const dayMatch =
    normalized.match(/([a-zA-Z]+)[,\s]+(\d{1,2})(?:st|nd|rd|th)?[,\s]+(\d{4})/i) ||
    normalized.match(/(\d{1,2})(?:st|nd|rd|th)?[,\s]+([a-zA-Z]+)[,\s]+(\d{4})/i);

  if (dayMatch) {
    let mStr = dayMatch[1];
    let dStr = dayMatch[2];
    let yStr = dayMatch[3];
    if (/^\d+$/.test(mStr)) {
      const temp = mStr;
      mStr = dStr;
      dStr = temp;
    }
    const mIdx = monthNames.indexOf(mStr.toLowerCase());
    if (mIdx !== -1) {
      const mNum = (mIdx % 12) + 1;
      const dNum = parseInt(dStr, 10);
      const yNum = parseInt(yStr, 10);
      if (!isNaN(dNum) && !isNaN(yNum) && dNum >= 1 && dNum <= 31) {
        return {
          dateStr: `${yNum}-${String(mNum).padStart(2, "0")}-${String(dNum).padStart(2, "0")}`,
          type: "DATE",
        };
      }
    }
  }

  // Month only match (e.g., "January, 2026", "June 2026")
  const monthMatch = normalized.match(/([a-zA-Z]+)[,\s]+(\d{4})/i);
  if (monthMatch) {
    const mIdx = monthNames.indexOf(monthMatch[1].toLowerCase());
    if (mIdx !== -1) {
      const mNum = (mIdx % 12) + 1;
      const yNum = parseInt(monthMatch[2], 10);
      if (!isNaN(yNum)) {
        return {
          dateStr: `${yNum}-${String(mNum).padStart(2, "0")}`,
          type: "MONTH",
        };
      }
    }
  }

  return null;
}

export function cleanQuotation(raw: string): string {
  if (!raw) return "";
  const s = raw
    .replace(/([0-9]+[.)\s]*)?price\s*:?\s*as\s+per\s+(?:your\s+)?quotations?\s*(?:no\.?)?\s*[:\-\s]*/gi, " ")
    .replace(/\bquotations?\s*(?:no\.?)?\s*[:\s]*/gi, " ")
    .replace(/^[:\s\-.,]+|[:\s\-.,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || /^[:\-.,\s]+$/.test(s)) return "";
  return s;
}

/**
 * Smart PO Excel Parser
 * Capable of dynamically extracting header metadata, item rows,
 * and footer remarks (Use by Dept, Purpose/Project, Delivery Schedule, Quotation Remarks).
 */
export async function parsePoExcelBuffer(
  buffer: Buffer,
  filename: string = ""
): Promise<ParsedPoResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);

  const s = wb.worksheets[0];
  if (!s) {
    throw new Error("File Excel tidak memiliki worksheet aktif.");
  }

  let poNumber = "";
  let poDate: Date | null = null;
  let supplierName: string | null = null;
  let department: string | null = null;
  let project: string | null = null;
  let destinationArea: string | null = null;
  let deliveryStr: string | null = null;
  let quotation: string | null = null;

  // 1. Scan Metadata (Rows 1 to 25)
  for (let r = 1; r <= Math.min(25, s.rowCount); r++) {
    const row = s.getRow(r);
    for (let c = 1; c <= 25; c++) {
      const v = String(getCellValue(row.getCell(c)) || "").trim();
      const upper = v.toUpperCase();

      // PO Number matching
      if (upper.includes("PO NO") && !poNumber) {
        const match = v.match(/PO\s*NO\.?\s*[:\-]?\s*([0-9A-Z\/_\-]+)/i);
        if (match && match[1] && match[1].length > 3) {
          poNumber = match[1];
        } else {
          const right = String(
            getCellValue(row.getCell(c + 1)) || getCellValue(row.getCell(c + 2)) || ""
          ).trim();
          const below = String(
            getCellValue(s.getRow(r + 1).getCell(c)) ||
              getCellValue(s.getRow(r + 1).getCell(c + 1)) ||
              ""
          ).trim();

          if (right && right !== ":") poNumber = right.replace(/^:\s*/, "");
          else if (below) poNumber = below.replace(/^:\s*/, "");
        }
      }

      // Date matching
      if (
        (upper === "DATE" || upper.startsWith("DATE :") || upper.startsWith("DATE:")) &&
        !poDate
      ) {
        for (let offset = 1; offset <= 3; offset++) {
          const val = getCellValue(row.getCell(c + offset));
          if (val && val !== ":") {
            if (val instanceof Date) {
              poDate = val;
            } else {
              const d = new Date(String(val));
              if (!isNaN(d.getTime())) poDate = d;
            }
            break;
          }
        }
      }

      // Supplier matching
      if ((upper === "TO" || upper === "TO :" || upper === "TO:") && !supplierName) {
        for (let offset = 1; offset <= 3; offset++) {
          const val = String(getCellValue(row.getCell(c + offset)) || "").trim();
          if (val && val !== ":") {
            supplierName = val;
            break;
          }
        }
      }
    }
  }

  // Fallbacks from filename if cells were unmerged/shifted
  if (!poNumber && filename) {
    const m = filename.match(/^([0-9]{4}[A-Za-z0-9\-]+)/);
    if (m) poNumber = m[1];
  }
  if (!supplierName && filename) {
    const m = filename.match(/\(([^)]+)\)/);
    if (m) supplierName = m[1];
  }

  // 2. Detect Header Row dynamically
  let headerRow = -1;
  const colMap: Record<string, number> = {};

  for (let r = 1; r <= Math.min(30, s.rowCount); r++) {
    const row = s.getRow(r);
    let matchScore = 0;
    const tempCols: Record<string, number> = {};

    for (let c = 1; c <= 25; c++) {
      const v = String(getCellValue(row.getCell(c)) || "").trim().toUpperCase();
      if (!v) continue;

      if (v === "NO" || v === "NO.") {
        tempCols.no = c;
        matchScore++;
      } else if (v.includes("DESCRIPTION")) {
        if (!tempCols.desc) tempCols.desc = c;
        matchScore++;
      } else if (v.includes("PART NO")) {
        if (!tempCols.partNo) tempCols.partNo = c;
        matchScore++;
      } else if (v === "QTY" || v.includes("QTY ORDER") || v.includes("QUANTITY")) {
        if (!tempCols.qty) tempCols.qty = c;
        matchScore++;
      } else if (v === "UNIT") {
        if (!tempCols.unit) tempCols.unit = c;
        matchScore++;
      } else if (v.includes("UNIT PRICE") || v.includes("PRICE/UNIT")) {
        if (!tempCols.unitPrice) tempCols.unitPrice = c;
        matchScore++;
      } else if (v === "AMOUNT" || v.includes("TOTAL AMOUNT")) {
        if (!tempCols.amount) tempCols.amount = c;
        matchScore++;
      } else if (v.includes("SPEC") || v.includes("SIZE")) {
        if (!tempCols.spec) tempCols.spec = c;
      } else if (v.includes("PACKAGE") || v.includes("PACKAGING")) {
        if (!tempCols.package) tempCols.package = c;
      }
    }

    if (matchScore >= 3) {
      headerRow = r;
      Object.assign(colMap, tempCols);
      break;
    }
  }

  // 3. Extract Items & Scan Footers
  const items: ParsedPoItem[] = [];
  if (headerRow > 0) {
    for (let r = headerRow + 1; r <= Math.min(100, s.rowCount); r++) {
      const row = s.getRow(r);

      // Check footer stop markers
      let isEnd = false;
      for (let c = 1; c <= 5; c++) {
        const v = String(getCellValue(row.getCell(c)) || "").trim().toUpperCase();
        if (
          v === "SUB TOTAL" ||
          v === "SUBTOTAL" ||
          v === "TOTAL" ||
          v.startsWith("REMARKS") ||
          v === "NOTES"
        ) {
          isEnd = true;
          break;
        }
      }

      if (isEnd) {
        // Deep scan footer from r up to min(r + 35, rowCount)
        for (let fr = r; fr <= Math.min(r + 35, s.rowCount); fr++) {
          const fRow = s.getRow(fr);
          for (let fc = 1; fc <= 20; fc++) {
            const fv = String(getCellValue(fRow.getCell(fc)) || "").trim();
            if (!fv) continue;
            const upper = fv.toUpperCase();

            // 1. Use by Dept
            if (/USE\s*BY\s*DEP/i.test(upper) && !department) {
              if (fv.includes(":")) {
                const after = fv.split(":").slice(1).join(":").trim();
                if (after && !/^(use\s*by\s*dept\.?|department)$/i.test(after)) {
                  department = after;
                }
              }
              if (!department) {
                for (let offset = 1; offset <= 8; offset++) {
                  const nextVal = String(getCellValue(fRow.getCell(fc + offset)) || "").trim();
                  let val = nextVal.includes(":") ? nextVal.split(":").slice(1).join(":").trim() : nextVal;
                  const cleaned = val.replace(/^[:\s\-]+/, "").trim();
                  if (
                    cleaned &&
                    cleaned !== ":" &&
                    cleaned !== "-" &&
                    !/^(use\s*by\s*dept\.?|department|notes?)$/i.test(cleaned)
                  ) {
                    department = cleaned;
                    break;
                  }
                }
              }
            }

            // 2. Purpose / Project / Usage for
            if (/PURPOSE|PROPOSE|USAGE\s*FOR/i.test(upper) && !project) {
              if (fv.includes(":")) {
                const after = fv.split(":").slice(1).join(":").trim();
                if (
                  after &&
                  !/^(purpose|propose|project|usage\s*for)$/i.test(after) &&
                  !/^(purpose|propose)\s*\/\s*project$/i.test(after)
                ) {
                  project = after;
                }
              }
              if (!project) {
                for (let offset = 1; offset <= 8; offset++) {
                  const nextVal = String(getCellValue(fRow.getCell(fc + offset)) || "").trim();
                  let val = nextVal.includes(":") ? nextVal.split(":").slice(1).join(":").trim() : nextVal;
                  const cleaned = val.replace(/^[:\s\-]+/, "").trim();
                  if (
                    cleaned &&
                    cleaned !== ":" &&
                    cleaned !== "-" &&
                    !/^(purpose\s*\/\s*project|propose\s*\/\s*project|purpose|propose|project|usage\s*for|notes?|sub\s*total|total|vat.*)$/i.test(cleaned)
                  ) {
                    project = cleaned;
                    break;
                  }
                }
              }
            }

            // 3. Delivery Schedule (Finish, Start, Schedule, Date, etc.)
            if (
              /DELIVERY/i.test(upper) &&
              (/FINISH|START|SCHEDULE|OPTIONAL|DATE|ORDER|PARTIAL/i.test(upper) || /\b20\d{2}\b/.test(upper)) &&
              !upper.includes("MAXIMUM RECEIVING") &&
              !upper.includes("SHORTAGE PART") &&
              !deliveryStr
            ) {
              deliveryStr = fv;
              if (!/\b20\d{2}\b/.test(deliveryStr)) {
                for (let offset = 1; offset <= 6; offset++) {
                  const nextVal = String(getCellValue(fRow.getCell(fc + offset)) || "").trim();
                  if (nextVal && nextVal !== ":") {
                    deliveryStr = `${deliveryStr} ${nextVal}`;
                    if (/\b20\d{2}\b/.test(nextVal)) break;
                  }
                }
              }
            }

            // 4. Delivery Location / Destination Area (e.g. PT. SAKAE RIKEN INDONESIA (PPIC & Logistics Area))
            if (/SAKAE\s*RIKEN\s*INDONESIA|PT\.\s*SRI/i.test(upper) && !destinationArea) {
              let areaText = fv;
              for (let offset = 1; offset <= 4; offset++) {
                const nVal = String(getCellValue(fRow.getCell(fc + offset)) || "").trim();
                if (nVal) areaText += ` ${nVal}`;
              }
              const m = areaText.match(/\(([^)]+)\)/);
              if (m && /area|plant|dept|warehouse|lobby|logistic/i.test(m[1])) {
                destinationArea = m[1].trim();
              }
            }

            // 5. Quotation / Remarks
            if (
              (/PRICE\s*AS\s*PER/i.test(upper) || (/QUOTATION/i.test(upper) && !/PRICE/i.test(upper))) &&
              !quotation
            ) {
              let combined = fv;
              for (let offset = 1; offset <= 6; offset++) {
                const nextVal = String(getCellValue(fRow.getCell(fc + offset)) || "").trim();
                if (nextVal && nextVal !== ":" && !nextVal.toUpperCase().includes("PRICE AS PER")) {
                  combined = `${combined} ${nextVal}`;
                }
              }
              const cleanedQ = cleanQuotation(combined);
              if (cleanedQ && cleanedQ.length > 2) {
                quotation = cleanedQ;
              }
            }
          }
        }
        break;
      }

      // Read cells with merged offset tolerance
      const noVal = colMap.no ? getCellValue(row.getCell(colMap.no)) : null;

      let descVal = colMap.desc ? getCellValue(row.getCell(colMap.desc)) : null;
      if (!descVal && colMap.desc) {
        for (let off = 1; off <= 3; off++) {
          const tryVal = getCellValue(row.getCell(colMap.desc + off));
          if (tryVal && typeof tryVal === "string" && tryVal.length > 2) {
            descVal = tryVal;
            break;
          }
        }
      }

      let partNoVal = colMap.partNo ? getCellValue(row.getCell(colMap.partNo)) : null;
      if (!partNoVal && colMap.partNo) {
        for (let off = 1; off <= 2; off++) {
          const tryVal = getCellValue(row.getCell(colMap.partNo + off));
          if (tryVal && typeof tryVal === "string" && tryVal.length > 2) {
            partNoVal = tryVal;
            break;
          }
        }
      }

      const specVal = colMap.spec ? getCellValue(row.getCell(colMap.spec)) : null;
      const packageSpecVal = colMap.package
        ? getCellValue(row.getCell(colMap.package))
        : null;

      const qtyVal = colMap.qty ? getCellValue(row.getCell(colMap.qty)) : null;
      const unitVal = colMap.unit ? getCellValue(row.getCell(colMap.unit)) : null;
      const unitPriceVal = colMap.unitPrice
        ? getCellValue(row.getCell(colMap.unitPrice))
        : null;
      const amountVal = colMap.amount ? getCellValue(row.getCell(colMap.amount)) : null;

      const numQty = cleanNumber(qtyVal);
      const numPrice = cleanNumber(unitPriceVal);
      const numAmount = cleanNumber(amountVal);

      // Row is valid only if it has a positive quantity (qty > 0) and description or part number
      if (numQty > 0 && (descVal || partNoVal)) {
        const descUpper = String(descVal || "").toUpperCase();
        let itemType: "GOODS" | "SERVICE" = "GOODS";

        // Distinguish Service vs Goods
        if (
          (descUpper.includes("JASA") ||
            descUpper.includes("SERVICE") ||
            descUpper.includes("ONGKIR") ||
            descUpper.includes("REPAIR") ||
            descUpper.includes("KALIBRASI")) &&
          !descUpper.includes("SERVICE PART") &&
          !descUpper.includes("SERVICE PARTS")
        ) {
          itemType = "SERVICE";
        }

        items.push({
          no: items.length + 1,
          description: descVal ? String(descVal).trim() : "-",
          partNo: partNoVal ? String(partNoVal).trim() : null,
          specification: specVal ? String(specVal).trim() : null,
          packageSpec: packageSpecVal ? String(packageSpecVal).trim() : null,
          qty: numQty,
          unit: unitVal ? String(unitVal).trim() : null,
          unitPrice: numPrice,
          amount: numAmount || numQty * numPrice,
          itemType,
        });
      }
    }
  }

  // Parse delivery schedule
  const parsedDelivery = deliveryStr ? parseDeliverySchedule(deliveryStr) : null;

  return {
    poNumber,
    poDate,
    supplierName,
    department,
    project,
    destinationArea,
    expectedDelivery: parsedDelivery?.dateStr || null,
    deliveryDateType: parsedDelivery?.type || "DATE",
    deliveryStr,
    notes: quotation,
    headerRow,
    items,
    detectedColumns: colMap,
  };
}
