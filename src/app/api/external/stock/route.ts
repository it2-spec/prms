import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateExternalApiKey } from "@/lib/external-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/external/stock
 * Mengambil saldo stok terkini per chemical / item per gudang secara real-time
 * Query params:
 *  - warehouseCode: string (e.g. "WH-PLANT1", "WH-PLANT2", "WH-PPIC", "WH-PREP")
 *  - itemCode: string (kode part atau painting code spesifik)
 *  - search: string (pencarian nama/kode)
 *  - onlyInStock: "true" | "false" (default: false, hanya tampilkan yang memiliki saldo > 0)
 */
export async function GET(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const { searchParams } = new URL(request.url);
    const warehouseCode = searchParams.get("warehouseCode")?.trim();
    const itemCode = searchParams.get("itemCode")?.trim();
    const search = searchParams.get("search")?.toLowerCase().trim();
    const onlyInStock = searchParams.get("onlyInStock") === "true";

    // 1. Resolve Warehouse Filter
    let targetWarehouse: { id: string; code: string; name: string } | null = null;
    if (warehouseCode) {
      targetWarehouse = await prisma.warehouse.findFirst({
        where: {
          code: { equals: warehouseCode, mode: "insensitive" },
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });
      if (!targetWarehouse) {
        return NextResponse.json(
          { success: false, error: `Gudang dengan kode "${warehouseCode}" tidak ditemukan` },
          { status: 404 }
        );
      }
    }

    const warehouses = targetWarehouse
      ? [targetWarehouse]
      : await prisma.warehouse.findMany({
          where: { isActive: true },
          select: { id: true, code: true, name: true },
          orderBy: { code: "asc" },
        });

    // 2. Resolve Items
    const itemWhere: any = { isActive: true };
    if (itemCode) {
      itemWhere.OR = [
        { code: { equals: itemCode, mode: "insensitive" } },
        { paintingCode: { equals: itemCode, mode: "insensitive" } },
      ];
    } else if (search) {
      itemWhere.OR = [
        { code: { contains: search, mode: "insensitive" } },
        { paintingCode: { contains: search, mode: "insensitive" } },
        { name: { contains: search, mode: "insensitive" } },
      ];
    }

    const items = await prisma.item.findMany({
      where: itemWhere,
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        paintingCode: true,
        name: true,
        unit: true,
        packageUnit: true,
        packageSize: true,
      },
    });

    const itemIds = items.map((i) => i.id);
    const warehouseIds = warehouses.map((w) => w.id);

    // 3. Ambil Saldo Awal Fisik (ItemInitialStock)
    const initialStocks = await prisma.itemInitialStock.findMany({
      where: {
        itemId: { in: itemIds },
        warehouseId: { in: warehouseIds },
      },
      select: {
        itemId: true,
        warehouseId: true,
        packageQty: true,
        baseQty: true,
      },
    });
    const initialMap = new Map<string, { pkg: number; base: number }>();
    for (const is of initialStocks) {
      const key = `${is.warehouseId}_${is.itemId}`;
      initialMap.set(key, {
        pkg: Number(is.packageQty || 0),
        base: Number(is.baseQty || 0),
      });
    }

    // 4. Ambil Total Incoming / Receiving per Warehouse & Item
    const receivingRows = await prisma.receivingDetail.findMany({
      where: {
        itemId: { in: itemIds },
        receiving: {
          warehouseId: { in: warehouseIds },
          status: { in: ["VERIFIED", "RECEIVED", "CLOSED"] },
        },
      },
      select: {
        itemId: true,
        qtyReceived: true,
        receiving: { select: { warehouseId: true } },
      },
    });
    const incomingMap = new Map<string, number>(); // key: `${warehouseId}_${itemId}` -> baseQty
    for (const r of receivingRows) {
      const key = `${r.receiving.warehouseId}_${r.itemId}`;
      incomingMap.set(key, (incomingMap.get(key) || 0) + Number(r.qtyReceived || 0));
    }

    // 5. Ambil Total Outgoing / Pemakaian per Warehouse & Item
    const outgoingRows = await prisma.stockOutgoingDetail.findMany({
      where: {
        itemId: { in: itemIds },
        stockOutgoing: {
          warehouseId: { in: warehouseIds },
          status: "COMPLETED",
        },
      },
      select: {
        itemId: true,
        packageQty: true,
        baseQty: true,
        stockOutgoing: { select: { warehouseId: true } },
      },
    });
    const outgoingMap = new Map<string, { pkg: number; base: number }>();
    for (const o of outgoingRows) {
      const key = `${o.stockOutgoing.warehouseId}_${o.itemId}`;
      const existing = outgoingMap.get(key) || { pkg: 0, base: 0 };
      outgoingMap.set(key, {
        pkg: existing.pkg + Number(o.packageQty || 0),
        base: existing.base + Number(o.baseQty || 0),
      });
    }

    // 6. Hitung Saldo Stok
    const results: any[] = [];

    for (const wh of warehouses) {
      for (const it of items) {
        const key = `${wh.id}_${it.id}`;
        const pkgSize = Number(it.packageSize ?? 1) || 1;

        const init = initialMap.get(key) || { pkg: 0, base: 0 };
        const inBase = incomingMap.get(key) || 0;
        const inPkg = pkgSize > 0 ? inBase / pkgSize : inBase;

        const out = outgoingMap.get(key) || { pkg: 0, base: 0 };

        const currentPkg = Math.max(0, Math.round((init.pkg + inPkg - out.pkg) * 100) / 100);
        const currentBase = Math.max(0, Math.round((init.base + inBase - out.base) * 100) / 100);

        if (onlyInStock && currentPkg <= 0 && currentBase <= 0) {
          continue;
        }

        results.push({
          itemId: it.id,
          itemCode: it.code,
          paintingCode: it.paintingCode,
          itemName: it.name,
          unit: it.unit || "kg",
          packageUnit: it.packageUnit || "Pail",
          packageSize: pkgSize,
          warehouseId: wh.id,
          warehouseCode: wh.code,
          warehouseName: wh.name,
          initialStockPkgQty: init.pkg,
          initialStockBaseQty: init.base,
          totalInPkgQty: Math.round(inPkg * 100) / 100,
          totalInBaseQty: Math.round(inBase * 100) / 100,
          totalOutPkgQty: out.pkg,
          totalOutBaseQty: Math.round(out.base * 100) / 100,
          currentStockPkgQty: currentPkg,
          currentStockBaseQty: currentBase,
        });
      }
    }

    return NextResponse.json({
      success: true,
      total: results.length,
      warehouseFilter: warehouseCode || "ALL",
      data: results,
    });
  } catch (error: any) {
    console.error("Error in GET /api/external/stock:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data stok" },
      { status: 500 }
    );
  }
}

