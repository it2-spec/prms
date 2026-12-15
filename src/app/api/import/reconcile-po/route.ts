import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { normalizeName } from "@/lib/utils";
import { findBestMatch } from "@/lib/string-similarity";

export const runtime = "nodejs";
export const maxDuration = 120;

function normalizePONumber(raw: string): string {
  return (raw || "").trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * POST /api/import/reconcile-po
 *
 * Upload incoming.xlsx → bandingkan dengan semua PO di database
 * Hasilkan laporan rekonsiliasi berbasis data Master Item (Item.packageSize & Item.packageUnit)
 */
export async function POST(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const supplierIdFilter = (formData.get("supplierId") as string | null)?.trim() || "";
    if (!file) {
      return NextResponse.json({ error: "File incoming tidak ditemukan" }, { status: 400 });
    }

    // ── Parse incoming.xlsx ────────────────────────────────────────────────
    // Format template: NO | RECEIVING DATE | SUPPLIER NAME | PACKAGING |
    //   NO. DN | PO NO. | USER | CODE | PART NAME | UNIT | QTY | UNIT PRICE | TOTAL AMOUNT
    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer as any);
    const ws = wb.worksheets[0];

    // ── Deteksi header row dan kolom secara dinamis ─────────────────────────
    let headerRow = 1;
    let colPONo: number | null = 6;
    let colCode: number | null = null;
    let colPartName: number | null = 9;
    let colUnit: number | null = 10;
    let colQty: number | null = 11;
    let colDN: number | null = 5;
    let colReceiveDate: number | null = 2;
    let colPackaging: number | null = 4;
    let colUnitPrice: number | null = 12;

    ws.eachRow((row, rn) => {
      if (rn > 5) return;
      for (let c = 1; c <= 20; c++) {
        const v = String(row.getCell(c).value ?? "").trim().toUpperCase();
        if (v === "PO NO." || v === "PO NO" || v === "PO NUMBER" || v === "NOMOR PO") { headerRow = rn; colPONo = c; }
        else if ((v === "CODE" || v === "KODE" || v === "ITEM CODE" || v === "KODE BARANG") && rn === headerRow) colCode = c;
        else if ((v === "PART NAME" || v === "PART" || v === "DESCRIPTIONS" || v === "DESCRIPTION" || v === "NAMA BARANG") && rn === headerRow) colPartName = c;
        else if ((v === "UNIT" || v === "SATUAN") && rn === headerRow) colUnit = c;
        else if ((v.includes("RECEIVED QTY") || v.includes("QTY DITERIMA") || v === "RECEIVED QTY") && rn === headerRow) colQty = c;
        else if ((v === "QTY" || v === "QUANTITY") && rn === headerRow && !colQty) colQty = c;
        else if ((v === "NO. DN" || v === "NO DN" || v.includes("SURAT JALAN") || v === "NO SJ") && rn === headerRow) colDN = c;
        else if ((v === "RECEIVING DATE" || v === "RECEIVE DATE" || v === "RECEIVED DATE" || v === "TGL RECEIVE") && rn === headerRow) colReceiveDate = c;
        else if ((v === "PACKAGING" || v === "KEMASAN") && rn === headerRow) colPackaging = c;
        else if ((v === "UNIT PRICE" || v === "HARGA" || v === "PRICE") && rn === headerRow) colUnitPrice = c;
      }
    });

    type IncomingItem = {
      code: string; // item code e.g. "SI9", "SI16"
      description: string;
      receivedQty: number;
      unit: string;
      suratJalans: string[];
    };
    type RawShipment = {
      suratJalan: string;
      receiveDate: string;
      code: string;
      partName: string;
      qty: number;
      unit: string;
      unitPrice: number;
    };
    type IncomingPO = {
      poNumber: string;
      items: Map<string, IncomingItem>; // item code → aggregated item
      rawShipments: RawShipment[];
    };

    const incomingPOMap = new Map<string, IncomingPO>();

    ws.eachRow((row, rn) => {
      if (rn <= headerRow) return;
      const poNo = colPONo ? String(row.getCell(colPONo).value ?? "").trim() : "";
      if (!poNo) return;

      const rawCode = colCode ? String(row.getCell(colCode).value ?? "").trim().toUpperCase() : "";
      // Filter out surat jalan / delivery note numbers that were accidentally in code column
      const code = (rawCode.includes("/DLV/") || rawCode.includes("DLV") || rawCode.includes("/DN/")) ? "" : rawCode;
      const partName = colPartName ? String(row.getCell(colPartName).value ?? "").trim() : "";

      // ── Smart Unit & Qty Extraction (Handles shifted columns) ─────────
      let rawUnitVal = colUnit ? row.getCell(colUnit).value : null;
      let rawQtyVal = colQty ? row.getCell(colQty).value : null;

      let unit = rawUnitVal != null ? String(rawUnitVal).trim() : "";
      let qty = typeof rawQtyVal === "number" ? rawQtyVal : Number(String(rawQtyVal ?? "").replace(/,/g, "")) || 0;

      // Deteksi jika kolom tergeser (misal: colUnit berisi angka QTY 30, dan colQty berisi mata uang "IDR" atau kosong/0)
      const isUnitNumeric = typeof rawUnitVal === "number" || (!isNaN(Number(unit)) && unit !== "" && !/^[a-zA-Z\s]+$/.test(unit));
      const isQtyCurrencyOrNonNumeric = typeof rawQtyVal !== "number" && (
        isNaN(Number(rawQtyVal)) ||
        rawQtyVal === null ||
        rawQtyVal === undefined ||
        ["IDR", "USD", "JPY", "EUR", "SGD", "RP"].includes(String(rawQtyVal).toUpperCase().trim())
      );

      if (isUnitNumeric && (isQtyCurrencyOrNonNumeric || qty === 0)) {
        const detectedQty = Number(rawUnitVal);
        if (!isNaN(detectedQty) && detectedQty > 0) {
          qty = detectedQty;
          unit = ""; // Kosongkan unit agar angka 30 tidak menjadi satuan barang
        }
      }

      // Bersihkan jika unit masih berupa angka murni (tidak ada satuan yang valid berupa angka murni seperti "30")
      if (!isNaN(Number(unit)) && unit !== "") {
        unit = "";
      }

      const dn = colDN ? String(row.getCell(colDN).value ?? "").trim() : "";
      const unitPrice = colUnitPrice ? Number(row.getCell(colUnitPrice).value) || 0 : 0;
      const receiveDate = colReceiveDate ? String(row.getCell(colReceiveDate).value ?? "").trim() : "";

      const poNorm = normalizePONumber(poNo);

      if (!incomingPOMap.has(poNorm)) {
        incomingPOMap.set(poNorm, { poNumber: poNo, items: new Map(), rawShipments: [] });
      }

      const inPO = incomingPOMap.get(poNorm)!;
      inPO.rawShipments.push({
        suratJalan: dn,
        receiveDate,
        code,
        partName,
        qty,
        unit,
        unitPrice,
      });

      // Group by item code (primary) or by normalized part name (fallback if no code)
      const groupKey = code || normalizeName(partName);

      if (inPO.items.has(groupKey)) {
        const existing = inPO.items.get(groupKey)!;
        existing.receivedQty += qty;
        if (dn && !existing.suratJalans.includes(dn)) existing.suratJalans.push(dn);
      } else {
        inPO.items.set(groupKey, {
          code,
          description: partName,
          receivedQty: qty,
          unit,
          suratJalans: dn ? [dn] : [],
        });
      }
    });

    // ── Load Item Aliases dari Database ────────────────────────────────────
    let itemAliases: Record<string, string> = {};
    const normalizedAliases = new Map<string, string>();
    try {
      const dbAliases = await prisma.itemAlias.findMany({
        include: { item: { select: { name: true } } },
      });
      for (const a of dbAliases) {
        itemAliases[a.alias.toUpperCase()] = a.item.name;
        normalizedAliases.set(a.aliasNorm, a.item.name);
      }
    } catch (e) {
      console.warn("Could not load item aliases from DB, falling back to JSON:", e);
      try {
        const aliasPath = path.join(process.cwd(), "src", "data", "item-aliases.json");
        if (fs.existsSync(aliasPath)) {
          itemAliases = JSON.parse(fs.readFileSync(aliasPath, "utf-8") || "{}");
          for (const [k, v] of Object.entries(itemAliases)) {
            normalizedAliases.set(normalizeName(k), v);
          }
        }
      } catch {}
    }

    // ── Fetch POs from DB (opsional difilter per supplier) ──────────────────
    const dbPOs = await prisma.purchaseOrder.findMany({
      where: supplierIdFilter ? { supplierId: supplierIdFilter } : undefined,
      include: {
        supplier: { select: { id: true, name: true } },
        warehouse: { select: { id: true, name: true } },
        deliveries: {
          select: {
            id: true,
            suratJalan: true,
            status: true,
            shipDate: true,
          },
        },
        details: {
          select: {
            id: true,
            itemId: true,
            qty: true,
            unit: true,
            packageUnit: true,
            packageQty: true,
            unitPrice: true,
            receivedQty: true,
            deliveredQty: true,
            receivedPackageQty: true,
            item: {
              select: {
                id: true,
                name: true,
                code: true,
                paintingCode: true,
                unit: true,
                packageUnit: true,
                packageSize: true,
                aliases: {
                  select: { alias: true, aliasNorm: true },
                },
              },
            },
          },
          orderBy: { id: "asc" },
        },
      },
      orderBy: { poNumber: "asc" },
    });

    const dbPOMap = new Map<string, typeof dbPOs[0]>();
    for (const p of dbPOs) {
      dbPOMap.set(normalizePONumber(p.poNumber), p);
    }

    // ── Incoming-Centric Reconcile: Hanya proses PO yang ada di file Incoming ─
    type MatchType = "EXACT" | "FUZZY" | "ALIAS" | "QTY_MATCH" | "NONE";
    type QtyProposalEvidence = {
      key: string;
      incomingCode: string;
      incomingDescription: string;
      targetItemId: string;
      targetItemCode: string;
      targetItemName: string;
      poNumber: string;
    };

    const reconciled: any[] = [];
    const notInDB: string[] = [];
    const qtyProposalEvidence: QtyProposalEvidence[] = [];

    function resolveQtyMatch(
      incQty: number,
      poItem: { orderedQty: number; packageSize: number | null }
    ): number | null {
      if (incQty <= 0 || poItem.orderedQty <= 0) return null;
      if (Math.abs(incQty - poItem.orderedQty) < 0.001) {
        return incQty;
      }
      if (
        poItem.packageSize &&
        poItem.packageSize > 1 &&
        Math.abs(incQty * poItem.packageSize - poItem.orderedQty) < 0.001
      ) {
        return Math.round(incQty * poItem.packageSize * 100) / 100;
      }
      return null;
    }

    for (const [normPO, inPO] of incomingPOMap.entries()) {
      const dbPO = dbPOMap.get(normPO);
      if (!dbPO) {
        notInDB.push(inPO.poNumber);
        continue;
      }

      // Daftar item incoming yang tersedia untuk PO ini
      const availableIncoming = Array.from(inPO.items.values());
      const claimedKeys = new Set<string>();

      // Match items: Alias → Code Exact → Name Exact → Fuzzy Name
      const itemReconcile = dbPO.details.map((d) => {
        const dbItemCode = (d.item.code || "").toUpperCase();
        const dbPaintingCode = (d.item.paintingCode || "").toUpperCase();
        const dbItemName = d.item.name;
        let matched: IncomingItem | null = null;
        let matchType: MatchType = "NONE";
        let matchScore = 0;

        const masterPkgSize = d.item.packageSize ? Number(d.item.packageSize) : null;

        // 0. Prioritas 0: Cek Saved Alias (Database & Memory) — Qty-aware jika ada > 1 kandidat alias
        const aliasCandidates: { inc: IncomingItem; score: number }[] = [];
        for (const inc of availableIncoming) {
          const key = inc.code || normalizeName(inc.description);
          if (claimedKeys.has(key)) continue;

          let matchedAliasScore = 0;
          let savedTarget: string | null = null;
          if (inc.code && itemAliases[inc.code.toUpperCase()]) {
            savedTarget = itemAliases[inc.code.toUpperCase()];
          } else if (itemAliases[inc.description.toUpperCase()]) {
            savedTarget = itemAliases[inc.description.toUpperCase()];
          } else {
            const normDesc = normalizeName(inc.description);
            if (normalizedAliases.has(normDesc)) {
              savedTarget = normalizedAliases.get(normDesc)!;
            }
          }

          if (savedTarget) {
            const targetUpper = savedTarget.trim().toUpperCase();
            const targetNorm = normalizeName(savedTarget);
            const isMatch =
              targetUpper === dbItemCode ||
              targetUpper === dbItemName.toUpperCase() ||
              targetNorm === normalizeName(dbItemName) ||
              (d.item.code && targetUpper === d.item.code.toUpperCase());

            if (isMatch) {
              matchedAliasScore = 100;
            }
          }

          // Cek juga alias langsung di d.item.aliases (termasuk fuzzy kemiripan nama terhadap alias)
          if (matchedAliasScore === 0 && d.item.aliases && d.item.aliases.length > 0) {
            const normDesc = normalizeName(inc.description);
            const normCode = inc.code ? normalizeName(inc.code) : "";
            const hasDirectAlias = d.item.aliases.some(
              (a) => a.aliasNorm === normDesc || (normCode && a.aliasNorm === normCode)
            );
            if (hasDirectAlias) {
              matchedAliasScore = 100;
            } else {
              const fuzzyAlias = findBestMatch(
                inc.description,
                d.item.aliases,
                (a) => a.alias,
                0.85
              );
              if (fuzzyAlias && fuzzyAlias.score >= 0.85) {
                matchedAliasScore = Math.round(fuzzyAlias.score * 100);
              }
            }
          }

          if (matchedAliasScore > 0) {
            aliasCandidates.push({ inc, score: matchedAliasScore });
          }
        }

        if (aliasCandidates.length > 0) {
          const qtyPreferred =
            aliasCandidates.length > 1
              ? aliasCandidates.find(
                  (c) =>
                    resolveQtyMatch(c.inc.receivedQty, {
                      orderedQty: d.qty,
                      packageSize: masterPkgSize,
                    }) !== null
                )
              : undefined;
          const chosenAlias = qtyPreferred || aliasCandidates[0];
          matched = chosenAlias.inc;
          matchType = "ALIAS";
          matchScore = chosenAlias.score;
        }

        // 1. Prioritas 1: cocokkan berdasarkan KODE ITEM atau PAINTING CODE (paling andal)
        if (!matched && (dbItemCode || dbPaintingCode)) {
          for (const inc of availableIncoming) {
            const key = inc.code || normalizeName(inc.description);
            if (claimedKeys.has(key)) continue;
            if (inc.code && (inc.code === dbItemCode || (dbPaintingCode && inc.code === dbPaintingCode))) {
              matched = inc;
              matchType = "EXACT";
              matchScore = 100;
              break;
            }
          }
        }

        // 2. Prioritas 2: cocokkan berdasarkan nama persis
        if (!matched) {
          for (const inc of availableIncoming) {
            const key = inc.code || normalizeName(inc.description);
            if (claimedKeys.has(key)) continue;
            if (normalizeName(inc.description) === normalizeName(dbItemName)) {
              matched = inc;
              matchType = "EXACT";
              matchScore = 100;
              break;
            }
          }
        }

        // 3. Fallback: Smart Fuzzy Match berdasarkan nama
        if (!matched) {
          const unclaimed = availableIncoming.filter((inc) => !claimedKeys.has(inc.code || normalizeName(inc.description)));
          const fuzzyRes = findBestMatch(dbItemName, unclaimed, (c) => c.description, 0.78);
          if (fuzzyRes) {
            matched = fuzzyRes.candidate;
            matchType = fuzzyRes.matchType;
            matchScore = Math.round(fuzzyRes.score * 100);
          }
        }

        // Tandai item incoming sudah dipasangkan
        if (matched) {
          claimedKeys.add(matched.code || normalizeName(matched.description));
        }

        const orderedQty = d.qty;
        const receivedQty = matched?.receivedQty ?? 0;

        // ── Kunci Konversi Pail/Kemasan dari Master Item ──────────────────
        const packageUnit = d.item.packageUnit || d.packageUnit || null;

        const packageQty = masterPkgSize && masterPkgSize > 0
          ? Math.round((orderedQty / masterPkgSize) * 100) / 100
          : d.packageQty;

        const receivedPackageQty = masterPkgSize && masterPkgSize > 0
          ? Math.round((receivedQty / masterPkgSize) * 100) / 100
          : null;

        const completionPct = orderedQty > 0
          ? (receivedQty >= orderedQty ? 100 : Math.min(99, Math.floor((receivedQty / orderedQty) * 100)))
          : 0;
        const status = completionPct >= 100 ? ("COMPLETE" as const)
          : completionPct > 0 ? ("PARTIAL" as const)
          : ("PENDING" as const);

        return {
          id: d.id,
          itemId: d.itemId,
          code: d.item.code,
          description: d.item.name,
          unitPrice: Number(d.unitPrice),
          orderedQty,
          orderedUnit: d.unit || d.item.unit || "kg",
          packageQty,
          packageUnit,
          packageSize: masterPkgSize,
          receivedQty,
          receivedPackageQty,
          completionPct,
          status,
          suratJalans: matched?.suratJalans ?? [],
          matchType: matchType as MatchType,
          matchScore,
          incomingDescription: matched?.description ?? null,
          incomingCode: matched?.code ?? null,
        };
      });

      // ── Pass 0.5: Deteksi & Tukar Otomatis Alias/Fuzzy yang Tertukar bila Qty Pas 100% ──
      const swappedIndices = new Set<number>();
      for (let i = 0; i < itemReconcile.length; i++) {
        if (swappedIndices.has(i)) continue;
        const a = itemReconcile[i];
        if (!a.incomingDescription) continue;
        if (a.matchType !== "ALIAS" && a.matchType !== "FUZZY") continue;
        if (resolveQtyMatch(a.receivedQty, a) !== null) continue;

        for (let j = i + 1; j < itemReconcile.length; j++) {
          if (swappedIndices.has(j)) continue;
          const b = itemReconcile[j];
          if (!b.incomingDescription) continue;
          if (b.matchType !== "ALIAS" && b.matchType !== "FUZZY") continue;
          if (resolveQtyMatch(b.receivedQty, b) !== null) continue;

          const aFromB = resolveQtyMatch(b.receivedQty, a);
          const bFromA = resolveQtyMatch(a.receivedQty, b);
          if (aFromB === null || bFromA === null) continue;

          swappedIndices.add(i);
          swappedIndices.add(j);

          const aOrigDesc = a.incomingDescription;
          const aOrigCode = a.incomingCode;
          const aOrigSJs = a.suratJalans;
          const bOrigDesc = b.incomingDescription;
          const bOrigCode = b.incomingCode;
          const bOrigSJs = b.suratJalans;

          const makeSwappedUpdate = (
            target: typeof a,
            newReceivedQty: number,
            newDesc: string,
            newCode: string | null,
            newSJs: string[]
          ) => {
            const receivedPackageQty =
              target.packageSize && target.packageSize > 0
                ? Math.round((newReceivedQty / target.packageSize) * 100) / 100
                : null;
            const completionPct =
              target.orderedQty > 0
                ? newReceivedQty >= target.orderedQty
                  ? 100
                  : Math.min(99, Math.floor((newReceivedQty / target.orderedQty) * 100))
                : 0;
            const status =
              completionPct >= 100
                ? ("COMPLETE" as const)
                : completionPct > 0
                ? ("PARTIAL" as const)
                : ("PENDING" as const);
            return {
              ...target,
              receivedQty: newReceivedQty,
              receivedPackageQty,
              completionPct,
              status,
              suratJalans: newSJs,
              matchType: "QTY_MATCH" as MatchType,
              matchScore: 96,
              incomingDescription: newDesc,
              incomingCode: newCode,
            };
          };

          itemReconcile[i] = makeSwappedUpdate(a, aFromB, bOrigDesc, bOrigCode, bOrigSJs);
          itemReconcile[j] = makeSwappedUpdate(b, bFromA, aOrigDesc, aOrigCode, aOrigSJs);

          const keyA = normalizeName(bOrigDesc || bOrigCode || "");
          if (keyA) {
            qtyProposalEvidence.push({
              key: keyA,
              incomingCode: bOrigCode || "",
              incomingDescription: bOrigDesc,
              targetItemId: a.itemId,
              targetItemCode: a.code || "",
              targetItemName: a.description,
              poNumber: dbPO.poNumber,
            });
          }
          const keyB = normalizeName(aOrigDesc || aOrigCode || "");
          if (keyB) {
            qtyProposalEvidence.push({
              key: keyB,
              incomingCode: aOrigCode || "",
              incomingDescription: aOrigDesc,
              targetItemId: b.itemId,
              targetItemCode: b.code || "",
              targetItemName: b.description,
              poNumber: dbPO.poNumber,
            });
          }
          break;
        }
      }

      // ── Pass 1: Unique 1-to-1 Qty Signature Match di dalam PO ini ────────
      const unmatchedPoIndices = itemReconcile
        .map((it, idx) => (it.matchType === "NONE" ? idx : -1))
        .filter((idx) => idx !== -1);
      const unclaimedIncoming = availableIncoming.filter(
        (inc) => !claimedKeys.has(inc.code || normalizeName(inc.description))
      );

      if (unmatchedPoIndices.length > 0 && unclaimedIncoming.length > 0) {
        const poCandidatesByInc = new Map<number, number[]>();
        const incCandidatesByPo = new Map<number, { incIdx: number; resolvedQty: number }[]>();

        for (const poIdx of unmatchedPoIndices) {
          const poItem = itemReconcile[poIdx];
          for (let incIdx = 0; incIdx < unclaimedIncoming.length; incIdx++) {
            const inc = unclaimedIncoming[incIdx];
            const resolvedQty = resolveQtyMatch(inc.receivedQty, poItem);
            if (resolvedQty !== null) {
              const incList = incCandidatesByPo.get(poIdx) || [];
              incList.push({ incIdx, resolvedQty });
              incCandidatesByPo.set(poIdx, incList);

              const poList = poCandidatesByInc.get(incIdx) || [];
              poList.push(poIdx);
              poCandidatesByInc.set(incIdx, poList);
            }
          }
        }

        for (const poIdx of unmatchedPoIndices) {
          const incCands = incCandidatesByPo.get(poIdx);
          if (!incCands || incCands.length !== 1) continue;
          const { incIdx, resolvedQty } = incCands[0];
          const poCands = poCandidatesByInc.get(incIdx);
          if (!poCands || poCands.length !== 1) continue;

          const inc = unclaimedIncoming[incIdx];
          const poItem = itemReconcile[poIdx];
          const key = inc.code || normalizeName(inc.description);
          claimedKeys.add(key);

          const masterPkgSize = poItem.packageSize;
          const receivedPackageQty =
            masterPkgSize && masterPkgSize > 0
              ? Math.round((resolvedQty / masterPkgSize) * 100) / 100
              : null;
          const completionPct =
            poItem.orderedQty > 0
              ? resolvedQty >= poItem.orderedQty
                ? 100
                : Math.min(99, Math.floor((resolvedQty / poItem.orderedQty) * 100))
              : 0;
          const status =
            completionPct >= 100
              ? ("COMPLETE" as const)
              : completionPct > 0
              ? ("PARTIAL" as const)
              : ("PENDING" as const);

          itemReconcile[poIdx] = {
            ...poItem,
            receivedQty: resolvedQty,
            receivedPackageQty,
            completionPct,
            status,
            suratJalans: inc.suratJalans,
            matchType: "QTY_MATCH",
            matchScore: 95,
            incomingDescription: inc.description,
            incomingCode: inc.code,
          };

          const proposalKey = normalizeName(inc.description || inc.code || "");
          if (proposalKey) {
            qtyProposalEvidence.push({
              key: proposalKey,
              incomingCode: inc.code,
              incomingDescription: inc.description,
              targetItemId: poItem.itemId,
              targetItemCode: poItem.code || "",
              targetItemName: poItem.description,
              poNumber: dbPO.poNumber,
            });
          }
        }
      }

      // Item PO yang belum terpenuhi (unclaimed PO items) untuk suggestion
      const unfulfilledPOItems = itemReconcile.filter((i) => i.receivedQty < i.orderedQty);

      // Item di incoming yang tidak cocok dengan item PO mana pun di database
      const unmatchedIncomingItems = availableIncoming
        .filter((inc) => !claimedKeys.has(inc.code || normalizeName(inc.description)))
        .map((inc) => {
          // Cari rekomendasi pasangan dari item PO yang belum terpenuhi
          const suggestions = unfulfilledPOItems.map((poi) => {
            let rank = 0;
            let reason = "";
            if (poi.orderedQty === inc.receivedQty) {
              rank += 50;
              reason = `QTY sama persis (${inc.receivedQty} ${inc.unit || poi.orderedUnit})`;
            }
            if (inc.code && poi.code && inc.code.toUpperCase() === poi.code.toUpperCase()) {
              rank += 80;
              reason = reason ? `${reason}, Kode sama (${poi.code})` : `Kode sama (${poi.code})`;
            } else if (inc.code && poi.code && (inc.code.includes(poi.code) || poi.code.includes(inc.code))) {
              rank += 30;
              reason = reason ? `${reason}, Kode mirip (${inc.code} ≈ ${poi.code})` : `Kode mirip (${inc.code} ≈ ${poi.code})`;
            }
            const sim = findBestMatch(poi.description, [inc], (c) => c.description, 0.4);
            if (sim && sim.score > 0.4) {
              rank += Math.round(sim.score * 70);
              const pct = Math.round(sim.score * 100);
              reason = reason ? `${reason}, Nama mirip (${pct}%)` : `Nama mirip (${pct}%)`;
            }
            return {
              poItemDescription: poi.description,
              poItemCode: poi.code,
              orderedQty: poi.orderedQty,
              orderedUnit: poi.orderedUnit,
              rank,
              reason: reason || "Item PO yang belum terpenuhi",
            };
          }).sort((a, b) => b.rank - a.rank);

          return {
            code: inc.code,
            description: inc.description,
            orderedQty: 0,
            receivedQty: inc.receivedQty,
            unit: inc.unit,
            suratJalans: inc.suratJalans,
            suggestedMatch: suggestions.length > 0 && suggestions[0].rank > 0 ? suggestions[0] : null,
          };
        });

      const completedItems = itemReconcile.filter((i) => i.status === "COMPLETE").length;
      const totalItems = itemReconcile.length;
      const overallPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

      const reconcileStatus =
        completedItems === totalItems ? ("CLOSED" as const)
        : completedItems > 0 ? ("PARTIAL" as const)
        : ("PENDING" as const);

      // Hitung perbedaan nama / discrepancy
      const discrepancyCount = unmatchedIncomingItems.length +
        itemReconcile.filter((i) => i.matchType === "FUZZY" || (i.status === "PENDING" && unmatchedIncomingItems.length > 0)).length;

      // ── Deteksi apakah PO / Incoming ini sudah pernah diinput sebelumnya / selesai di database ──
      const existingSJSet = new Set(
        (dbPO.deliveries || []).map((d) => (d.suratJalan || "").trim().toUpperCase()).filter(Boolean)
      );

      const incomingSJList = Array.from(
        new Set(
          inPO.rawShipments
            .map((s) => (s.suratJalan || "").trim().toUpperCase())
            .filter(Boolean)
        )
      );

      const totalDbOrdered = dbPO.details.reduce((sum, d) => sum + (d.qty || 0), 0);
      const totalDbReceived = dbPO.details.reduce((sum, d) => sum + (d.receivedQty || 0), 0);

      const isDbClosed = dbPO.status === "CLOSED" || dbPO.status === "RECEIVED";
      const isDbFullyReceived = totalDbOrdered > 0 && dbPO.details.every((d) => (d.receivedQty ?? 0) >= d.qty);
      const allIncomingSJsInDB =
        incomingSJList.length > 0 && incomingSJList.every((sj) => existingSJSet.has(sj));

      // Sudah pernah diinput jika PO sudah CLOSED di DB, atau barang sudah lengkap di DB, atau seluruh Surat Jalan sudah ada di DB
      const isAlreadyInputted = isDbClosed || isDbFullyReceived || (allIncomingSJsInDB && totalDbReceived > 0);

      let alreadyInputtedReason = "";
      if (isDbClosed) {
        alreadyInputtedReason = "PO sudah berstatus CLOSED di database";
      } else if (isDbFullyReceived) {
        alreadyInputtedReason = "Semua item PO sudah diterima lengkap di database";
      } else if (allIncomingSJsInDB) {
        alreadyInputtedReason = `Semua surat jalan (${incomingSJList.length} SJ) sudah tercatat di sistem`;
      }

      // Tandai masing-masing raw shipment apakah sudah pernah masuk di DB
      const rawShipmentsWithDBStatus = inPO.rawShipments.map((s) => {
        const sjNorm = (s.suratJalan || "").trim().toUpperCase();
        const alreadyInDB = (sjNorm && existingSJSet.has(sjNorm)) || isDbClosed || isDbFullyReceived;
        return {
          ...s,
          alreadyInDB,
        };
      });

      // Daftar semua baris fisik yang tercatat di Incoming untuk PO ini
      const allIncomingItems = availableIncoming.map((inc) => {
        const matchedPOItem = itemReconcile.find(
          (i) => i.incomingDescription === inc.description || (inc.code && i.code === inc.code)
        );
        const resolvedUnit = inc.unit || matchedPOItem?.orderedUnit || "";
        return {
          code: inc.code,
          description: inc.description,
          receivedQty: inc.receivedQty,
          unit: resolvedUnit,
          suratJalans: inc.suratJalans,
          isMatched: claimedKeys.has(inc.code || normalizeName(inc.description)),
        };
      });

      reconciled.push({
        poNumber: dbPO.poNumber,
        poId: dbPO.id,
        supplierId: dbPO.supplier.id,
        supplierName: dbPO.supplier.name,
        warehouseId: dbPO.warehouse?.id ?? null,
        warehouseName: dbPO.warehouse?.name ?? "-",
        inIncoming: true,
        reconcileStatus,
        dbStatus: dbPO.status,
        isAlreadyInputted,
        alreadyInputtedReason: alreadyInputtedReason || null,
        existingDeliveryCount: dbPO.deliveries?.length || 0,
        dbReceivedQtyTotal: totalDbReceived,
        items: itemReconcile,
        unmatchedIncomingItems,
        allIncomingItems,
        rawShipments: rawShipmentsWithDBStatus,
        discrepancyCount,
        totalOrderedItems: totalItems,
        completedItems,
        overallPct,
      });
    }

    // ── Pass 2: Snowball Learned Alias lintas PO dalam file upload yang sama ─
    const evidenceByKey = new Map<string, QtyProposalEvidence[]>();
    for (const ev of qtyProposalEvidence) {
      const list = evidenceByKey.get(ev.key) || [];
      list.push(ev);
      evidenceByKey.set(ev.key, list);
    }

    const unambiguousLearnedAliases = new Map<
      string,
      {
        targetItemId: string;
        targetItemCode: string;
        targetItemName: string;
        incomingCode: string;
        incomingDescription: string;
        poNumbers: string[];
      }
    >();

    for (const [key, evList] of evidenceByKey.entries()) {
      const targetIds = new Set(evList.map((e) => e.targetItemId));
      if (targetIds.size !== 1) continue; // Abaikan jika ambigu menunjuk ke 2 item berbeda
      const first = evList[0];
      const poNumbers = Array.from(new Set(evList.map((e) => e.poNumber)));
      unambiguousLearnedAliases.set(key, {
        targetItemId: first.targetItemId,
        targetItemCode: first.targetItemCode,
        targetItemName: first.targetItemName,
        incomingCode: first.incomingCode,
        incomingDescription: first.incomingDescription,
        poNumbers,
      });
    }

    if (unambiguousLearnedAliases.size > 0) {
      for (const po of reconciled) {
        if (!po.unmatchedIncomingItems?.length) continue;
        if (!po.items.some((it: any) => it.matchType === "NONE")) continue;

        const claimedUnmatchedIdx = new Set<number>();
        let modified = false;

        po.items = po.items.map((it: any) => {
          if (it.matchType !== "NONE") return it;

          for (let uIdx = 0; uIdx < po.unmatchedIncomingItems.length; uIdx++) {
            if (claimedUnmatchedIdx.has(uIdx)) continue;
            const u = po.unmatchedIncomingItems[uIdx];
            const uKey = normalizeName(u.description || u.code || "");
            const learned = unambiguousLearnedAliases.get(uKey);
            if (!learned || learned.targetItemId !== it.itemId) continue;

            claimedUnmatchedIdx.add(uIdx);
            modified = true;

            const masterPkgSize = it.packageSize;
            const resolvedQty =
              masterPkgSize &&
              masterPkgSize > 1 &&
              Math.abs(u.receivedQty * masterPkgSize - it.orderedQty) < 0.001
                ? Math.round(u.receivedQty * masterPkgSize * 100) / 100
                : u.receivedQty;

            const receivedPackageQty =
              masterPkgSize && masterPkgSize > 0
                ? Math.round((resolvedQty / masterPkgSize) * 100) / 100
                : null;
            const completionPct =
              it.orderedQty > 0
                ? resolvedQty >= it.orderedQty
                  ? 100
                  : Math.min(99, Math.floor((resolvedQty / it.orderedQty) * 100))
                : 0;
            const status =
              completionPct >= 100
                ? ("COMPLETE" as const)
                : completionPct > 0
                ? ("PARTIAL" as const)
                : ("PENDING" as const);

            return {
              ...it,
              receivedQty: resolvedQty,
              receivedPackageQty,
              completionPct,
              status,
              suratJalans: u.suratJalans || [],
              matchType: "QTY_MATCH" as const,
              matchScore: 92,
              incomingDescription: u.description,
              incomingCode: u.code || null,
            };
          }
          return it;
        });

        if (modified) {
          const matchedDescriptions = new Set(
            Array.from(claimedUnmatchedIdx).map(
              (idx) => po.unmatchedIncomingItems[idx].description
            )
          );
          po.unmatchedIncomingItems = po.unmatchedIncomingItems.filter(
            (_: any, idx: number) => !claimedUnmatchedIdx.has(idx)
          );
          if (po.allIncomingItems) {
            po.allIncomingItems = po.allIncomingItems.map((ai: any) =>
              matchedDescriptions.has(ai.description) ? { ...ai, isMatched: true } : ai
            );
          }
          const completedItems = po.items.filter((i: any) => i.status === "COMPLETE").length;
          const totalItems = po.items.length;
          po.completedItems = completedItems;
          po.overallPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;
          po.reconcileStatus =
            completedItems === totalItems
              ? "CLOSED"
              : completedItems > 0
              ? "PARTIAL"
              : "PENDING";
          po.discrepancyCount =
            po.unmatchedIncomingItems.length +
            po.items.filter(
              (i: any) =>
                i.matchType === "FUZZY" ||
                (i.status === "PENDING" && po.unmatchedIncomingItems.length > 0)
            ).length;
        }
      }
    }

    const qtyAliasProposals = Array.from(unambiguousLearnedAliases.entries())
      .map(([key, info]) => ({
        key,
        incomingCode: info.incomingCode,
        incomingDescription: info.incomingDescription,
        targetItemId: info.targetItemId,
        targetItemCode: info.targetItemCode,
        targetItemName: info.targetItemName,
        poCount: info.poNumbers.length,
        samplePoNumbers: info.poNumbers.slice(0, 5),
      }))
      .sort((a, b) => b.poCount - a.poCount);

    const pendingInputPOs = reconciled.filter((r) => !r.isAlreadyInputted).length;
    const alreadyInputtedPOs = reconciled.filter((r) => r.isAlreadyInputted).length;
    const discrepancyPendingCount = reconciled.filter((r) => !r.isAlreadyInputted && (r.discrepancyCount ?? 0) > 0).length;

    // Ringkasan nama barang incoming yang belum terpetakan di lintas PO
    const unmatchedSummaryMap = new Map<
      string,
      {
        key: string;
        code: string;
        description: string;
        poNumbers: string[];
        totalReceivedQty: number;
        suggestedPoItems: Array<{ itemId: string; code: string; name: string }>;
      }
    >();
    for (const po of reconciled) {
      const pendingPoItems: Array<{ itemId: string; code: string; name: string }> = po.items
        .filter((it: any) => it.status !== "COMPLETE")
        .map((it: any) => ({
          itemId: String(it.itemId),
          code: String(it.code || ""),
          name: String(it.description || ""),
        }));
      for (const u of po.unmatchedIncomingItems || []) {
        const key = normalizeName(u.description || u.code || "");
        if (!key) continue;
        const entry = unmatchedSummaryMap.get(key) || {
          key,
          code: String(u.code || ""),
          description: String(u.description || ""),
          poNumbers: [] as string[],
          totalReceivedQty: 0,
          suggestedPoItems: [] as Array<{ itemId: string; code: string; name: string }>,
        };
        const poNum = String(po.poNumber);
        if (!entry.poNumbers.includes(poNum)) {
          entry.poNumbers.push(poNum);
        }
        entry.totalReceivedQty += Number(u.receivedQty || 0);
        for (const cand of pendingPoItems) {
          if (!entry.suggestedPoItems.some((s) => s.itemId === cand.itemId)) {
            entry.suggestedPoItems.push(cand);
          }
        }
        unmatchedSummaryMap.set(key, entry);
      }
    }
    const unmatchedIncomingSummary = Array.from(unmatchedSummaryMap.values()).sort(
      (a, b) => b.poNumbers.length - a.poNumbers.length,
    );

    const summary = {
      totalInDB: dbPOs.length,
      totalInIncoming: incomingPOMap.size,
      matchedInDB: reconciled.length,
      notInDB: notInDB.length,
      dbPOsWithoutIncoming: dbPOs.length - reconciled.length, // PO di DB yang tidak ada di file incoming
      closedPOs: reconciled.filter((r) => r.reconcileStatus === "CLOSED").length,
      partialPOs: reconciled.filter((r) => r.reconcileStatus === "PARTIAL").length,
      pendingPOs: reconciled.filter((r) => r.reconcileStatus === "PENDING").length,
      discrepancyPOs: reconciled.filter((r) => (r.discrepancyCount ?? 0) > 0).length,
      fuzzyMatchedCount: reconciled.reduce((acc, po) => acc + po.items.filter((i: any) => i.matchType === "FUZZY").length, 0),
      qtyMatchedCount: reconciled.reduce((acc, po) => acc + po.items.filter((i: any) => i.matchType === "QTY_MATCH").length, 0),
      unmatchedIncomingCount: reconciled.reduce((acc, po) => acc + (po.unmatchedIncomingItems?.length || 0), 0),
      pendingInputPOs,
      alreadyInputtedPOs,
      discrepancyPendingCount,
    };

    return NextResponse.json({
      success: true,
      summary,
      reconciled,
      notInDB,
      unmatchedIncomingSummary,
      qtyAliasProposals,
    });
  } catch (err: any) {
    console.error("reconcile-po error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
