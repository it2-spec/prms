import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parsePoExcelBuffer, ParsedPoItem, parseDeliverySchedule } from "@/lib/excel-po-parser";
import { normalizeName, normalizeDepartment } from "@/lib/utils";
import { cleanItemName, levenshteinSimilarity, tokenDiceSimilarity } from "@/lib/string-similarity";

/**
 * Smart matching against Master Items and Item Aliases
 */
function findBestDbItem(
  desc: string,
  partNo: string | null | undefined,
  dbItems: any[],
  dbAliases: any[]
): any | null {
  const normDesc = normalizeName(desc);
  const cleanDesc = cleanItemName(desc);
  const cleanPart = partNo ? partNo.trim().toLowerCase().replace(/[^a-z0-9]/g, "") : "";

  // 1. Direct Part Number match on Item.code or paintingCode
  if (cleanPart) {
    const byCode = dbItems.find(
      (i) =>
        i.code.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanPart ||
        (i.paintingCode && i.paintingCode.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanPart)
    );
    if (byCode) return byCode;
  }

  // 2. Direct match on ItemAlias
  if (normDesc) {
    const aliasMatch = dbAliases.find(
      (a) => a.aliasNorm === normDesc || a.alias.toLowerCase() === desc.trim().toLowerCase()
    );
    if (aliasMatch && aliasMatch.item) return aliasMatch.item;
  }

  // 3. Exact Name match
  const exactName = dbItems.find(
    (i) => normalizeName(i.name) === normDesc || i.name.trim().toLowerCase() === desc.trim().toLowerCase()
  );
  if (exactName) return exactName;

  // 4. Clean description match (ignoring symbols and spacing)
  const cleanNameMatch = dbItems.find(
    (i) => cleanItemName(i.name) === cleanDesc && cleanDesc.length > 3
  );
  if (cleanNameMatch) return cleanNameMatch;

  // 5. Fuzzy / Token Dice match (score >= 0.75)
  let bestScore = 0;
  let bestMatch: any = null;

  for (const item of dbItems) {
    const itClean = cleanItemName(item.name);
    const score = tokenDiceSimilarity(cleanDesc, itClean);
    if (score > bestScore && score >= 0.75) {
      bestScore = score;
      bestMatch = item;
    }
  }

  return bestMatch;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "File Excel wajib diunggah" }, { status: 400 });
    }

    const filename = file.name || "";
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 1. Parse Excel buffer dynamically using our 100% verified parser
    const parsed = await parsePoExcelBuffer(buffer, filename);

    if (!parsed.items || parsed.items.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris item yang berhasil diekstrak dari file Excel ini." },
        { status: 400 }
      );
    }

    // 2. Match Supplier in Database
    const suppliers = await prisma.supplier.findMany({ where: { isActive: true } });
    let matchedSupplierId = "";
    let matchedSupplierName = parsed.supplierName || "";

    if (parsed.supplierName) {
      const normInputSup = normalizeName(parsed.supplierName);
      // Exact or contains match
      let supFound = suppliers.find((s) => {
        const normS = normalizeName(s.name);
        return normS === normInputSup || normS.includes(normInputSup) || normInputSup.includes(normS);
      });

      // Fuzzy fallback
      if (!supFound) {
        let bestSupScore = 0;
        for (const s of suppliers) {
          const sim = levenshteinSimilarity(normInputSup, normalizeName(s.name));
          if (sim > bestSupScore && sim >= 0.65) {
            bestSupScore = sim;
            supFound = s;
          }
        }
      }

      if (supFound) {
        matchedSupplierId = supFound.id;
        matchedSupplierName = supFound.name;
      }
    }

    // 3. Match Warehouse based on Destination Area, Dept, Project, or Filename
    const warehouses = await prisma.warehouse.findMany({ where: { isActive: true } });
    let matchedWarehouseId = "";
    let warehouseName = "";

    const destArea = (parsed.destinationArea || "").toUpperCase();
    const deptStr = (parsed.department || "").toUpperCase();
    const projStr = (parsed.project || "").toUpperCase();
    const fileStr = filename.toUpperCase();

    // Check explicit Destination Area in remarks (e.g. from "PT. SAKAE RIKEN INDONESIA (PPIC & Logistics Area)")
    if (destArea) {
      if (destArea.includes("PLANT 2") || destArea.includes("PAINTING 2")) {
        const wh = warehouses.find((w) => w.code === "WH-PLANT2" || w.name.toUpperCase().includes("PLANT 2"));
        if (wh) { matchedWarehouseId = wh.id; warehouseName = wh.name; }
      } else if (destArea.includes("PLANT 1") || destArea.includes("PAINTING 1") || destArea.includes("PAINTING PLANT 1")) {
        const wh = warehouses.find((w) => w.code === "WH-PLANT1" || w.name.toUpperCase().includes("PLANT 1"));
        if (wh) { matchedWarehouseId = wh.id; warehouseName = wh.name; }
      } else if (destArea.includes("PPIC") || destArea.includes("LOGISTIC") || destArea.includes("CHILD")) {
        const wh = warehouses.find((w) => w.code === "WH-PPIC" || w.name.toUpperCase().includes("PPIC") || w.name.toUpperCase().includes("CHILD"));
        if (wh) { matchedWarehouseId = wh.id; warehouseName = wh.name; }
      } else if (destArea.includes("PREP") || destArea.includes("PREPARATION")) {
        const wh = warehouses.find((w) => w.code === "WH-PREP" || w.name.toUpperCase().includes("PREP"));
        if (wh) { matchedWarehouseId = wh.id; warehouseName = wh.name; }
      }
    }

    // If not matched from destination area, route based on Department & Project & Filename
    if (!matchedWarehouseId) {
      const locSearchStr = `${deptStr} ${projStr} ${fileStr}`;

      // Priority 1: Plant 2 / Painting 2 -> Painting Plant 2 Area
      if (
        locSearchStr.includes("PLANT 2") ||
        locSearchStr.includes("PAINTING 2") ||
        locSearchStr.includes("PLAN 2") ||
        locSearchStr.includes("PLANT2")
      ) {
        const p2Wh = warehouses.find(
          (w) =>
            w.code.toUpperCase().includes("PLANT2") ||
            w.name.toUpperCase().includes("PLANT 2") ||
            w.name.toUpperCase().includes("PLAN 2")
        );
        if (p2Wh) {
          matchedWarehouseId = p2Wh.id;
          warehouseName = p2Wh.name;
        }
      }
      // Priority 2: Plant 1 / Painting 1 -> Painting Plant 1 Area
      else if (
        locSearchStr.includes("PLANT 1") ||
        locSearchStr.includes("PAINTING 1") ||
        locSearchStr.includes("PLAN 1") ||
        locSearchStr.includes("PLANT1") ||
        locSearchStr.includes("PAINT")
      ) {
        const p1Wh = warehouses.find(
          (w) =>
            w.code.toUpperCase().includes("PLANT1") ||
            w.name.toUpperCase().includes("PLANT 1") ||
            w.name.toUpperCase().includes("PLAN 1")
        );
        if (p1Wh) {
          matchedWarehouseId = p1Wh.id;
          warehouseName = p1Wh.name;
        }
      }
      // Priority 3: PPIC / Assembly / Childpart -> Warehouse Child Part PPIC
      else if (
        locSearchStr.includes("PPIC") ||
        locSearchStr.includes("CHILDPART") ||
        locSearchStr.includes("CHILD PART") ||
        locSearchStr.includes("ASSEMBLY") ||
        locSearchStr.includes("ASSY") ||
        locSearchStr.includes("LOGISTIC")
      ) {
        const ppicWh = warehouses.find(
          (w) =>
            w.code.toUpperCase().includes("PPIC") ||
            w.name.toUpperCase().includes("CHILDPART") ||
            w.name.toUpperCase().includes("CHILD PART") ||
            w.name.toUpperCase().includes("PPIC")
        );
        if (ppicWh) {
          matchedWarehouseId = ppicWh.id;
          warehouseName = ppicWh.name;
        }
      }
      // Priority 4: Production Preparation -> Production Preparation Area
      else if (locSearchStr.includes("PREPARATION") || locSearchStr.includes("PREP")) {
        const prepWh = warehouses.find(
          (w) =>
            w.code.toUpperCase().includes("PREP") ||
            w.name.toUpperCase().includes("PREPARATION")
        );
        if (prepWh) {
          matchedWarehouseId = prepWh.id;
          warehouseName = prepWh.name;
        }
      }
    }

    // Fallback: Default to WH-PPIC or WH-PLANT1
    if (!matchedWarehouseId && warehouses.length > 0) {
      const fallbackWh = warehouses.find((w) => w.code === "WH-PPIC") || warehouses.find((w) => w.code === "WH-PLANT1") || warehouses[0];
      if (fallbackWh) {
        matchedWarehouseId = fallbackWh.id;
        warehouseName = fallbackWh.name;
      }
    }

    // 4. Fetch DB Items & Aliases for Matching
    const [dbItems, dbAliases] = await Promise.all([
      prisma.item.findMany({
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          paintingCode: true,
          name: true,
          unit: true,
          packageUnit: true,
          packageSize: true,
          lastUnitPrice: true,
        },
      }),
      prisma.itemAlias.findMany({
        include: {
          item: {
            select: {
              id: true,
              code: true,
              paintingCode: true,
              name: true,
              unit: true,
              packageUnit: true,
              packageSize: true,
              lastUnitPrice: true,
            },
          },
        },
      }),
    ]);

    // 5. Build Matched Items Output (Hanya item dengan Qty > 0 yang disertakan)
    const mappedItems = parsed.items
      .filter((item: ParsedPoItem) => item.qty > 0)
      .map((item: ParsedPoItem) => {
        const matchedDbItem = findBestDbItem(item.description, item.partNo, dbItems, dbAliases);

      return {
        itemId: matchedDbItem ? matchedDbItem.id : "",
        matchedItemName: matchedDbItem ? matchedDbItem.name : null,
        matchedItemCode: matchedDbItem ? matchedDbItem.code : null,
        description: item.description,
        partNo: item.partNo || null,
        specification: item.specification || null,
        packageSpec: item.packageSpec || null,
        qty: item.qty,
        unit: item.unit || matchedDbItem?.unit || "Pcs",
        unitPrice:
          item.unitPrice > 0
            ? item.unitPrice
            : matchedDbItem?.lastUnitPrice
            ? Number(matchedDbItem.lastUnitPrice)
            : 0,
        amount: item.amount,
        itemType: item.itemType, // 'GOODS' or 'SERVICE'
        isMatched: Boolean(matchedDbItem),
      };
    });

    // 6. Response with full footer metadata (Dept, Project, Delivery, Quotation Remarks)
    const effectiveDelivery = parsed.expectedDelivery || parseDeliverySchedule(filename)?.dateStr || null;
    const effectiveDeliveryType = parsed.deliveryDateType || parseDeliverySchedule(filename)?.type || "DATE";

    return NextResponse.json({
      success: true,
      poNumber: parsed.poNumber,
      poDate: parsed.poDate ? parsed.poDate.toISOString() : null,
      supplierName: matchedSupplierName,
      matchedSupplierId,
      matchedWarehouseId,
      warehouseName,
      destinationArea: parsed.destinationArea || null,
      department: parsed.department ? (normalizeDepartment(parsed.department) !== "-" ? normalizeDepartment(parsed.department) : parsed.department) : null,
      rawDepartment: parsed.department || null,
      purposeProject: parsed.project || null,
      notes: parsed.notes || null,
      expectedDelivery: effectiveDelivery,
      deliveryDateType: effectiveDeliveryType,
      items: mappedItems,
    });
  } catch (error: any) {
    console.error("Excel PO upload error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal memproses file Excel PO" },
      { status: 500 }
    );
  }
}
