import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateExternalApiKey } from "@/lib/external-auth";
import { nextNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * GET /api/external/chemical-out
 * Mengambil riwayat pengeluaran / pemakaian chemical dari gudang
 * Query params:
 *  - startDate: "YYYY-MM-DD"
 *  - endDate: "YYYY-MM-DD"
 *  - warehouseCode: string
 *  - department: string
 *  - itemCode: string
 *  - page: number
 *  - limit: number
 */
export async function GET(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const warehouseCode = searchParams.get("warehouseCode")?.trim();
    const department = searchParams.get("department")?.trim();
    const itemCode = searchParams.get("itemCode")?.trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const skip = (page - 1) * limit;

    const where: any = { status: "COMPLETED" };

    if (startDate || endDate) {
      where.issuedAt = {};
      if (startDate) where.issuedAt.gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) where.issuedAt.lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    if (warehouseCode) {
      where.warehouse = {
        code: { equals: warehouseCode, mode: "insensitive" },
      };
    }

    if (department) {
      where.department = { contains: department, mode: "insensitive" };
    }

    if (itemCode) {
      where.details = {
        some: {
          item: {
            OR: [
              { code: { equals: itemCode, mode: "insensitive" } },
              { paintingCode: { equals: itemCode, mode: "insensitive" } },
            ],
          },
        },
      };
    }

    const [total, outgoings] = await Promise.all([
      prisma.stockOutgoing.count({ where }),
      prisma.stockOutgoing.findMany({
        where,
        skip,
        take: limit,
        orderBy: { issuedAt: "desc" },
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, name: true, username: true } },
          details: {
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
                },
              },
            },
          },
        },
      }),
    ]);

    const formatted = outgoings.map((o) => ({
      outgoingId: o.id,
      outgoingNumber: o.outgoingNumber,
      issuedAt: o.issuedAt.toISOString(),
      department: o.department,
      purpose: o.purpose,
      status: o.status,
      warehouse: {
        id: o.warehouse.id,
        code: o.warehouse.code,
        name: o.warehouse.name,
      },
      createdBy: o.createdBy ? { name: o.createdBy.name, username: o.createdBy.username } : null,
      items: o.details.map((d) => ({
        itemId: d.item.id,
        itemCode: d.item.code,
        paintingCode: d.item.paintingCode,
        itemName: d.item.name,
        packageQty: d.packageQty,
        packageUnit: d.item.packageUnit || "Pail",
        baseQty: Number(d.baseQty),
        unit: d.item.unit || "kg",
        packageSize: Number(d.item.packageSize ?? 1),
        notes: d.notes,
      })),
    }));

    return NextResponse.json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: formatted,
    });
  } catch (error: any) {
    console.error("Error in GET /api/external/chemical-out:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data chemical out" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/external/chemical-out
 * Mencatat pengeluaran / pemakaian chemical dari sistem/project eksternal
 * Body:
 * {
 *   "warehouseCode": "WH-PLANT1",
 *   "department": "Painting 1",
 *   "purpose": "Usage Produksi Line 1",
 *   "issuedAt": "2026-11-09T10:00:00.000Z", // opsional
 *   "validateStock": true, // opsional, default true
 *   "items": [
 *     {
 *       "itemCode": "ITM-CHM-001", // atau paintingCode atau itemId
 *       "packageQty": 2, // jumlah dalam kemasan (Pail/Can)
 *       "notes": "Lot A-123"
 *     }
 *   ]
 * }
 */
export async function POST(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const body = await request.json();
    const {
      warehouseCode,
      warehouseId: rawWarehouseId,
      department,
      purpose,
      issuedAt,
      validateStock = true,
      items,
    } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Array 'items' wajib disertakan dan tidak boleh kosong" },
        { status: 400 }
      );
    }

    // 1. Resolve Warehouse
    let warehouse: { id: string; code: string; name: string } | null = null;
    if (warehouseCode) {
      warehouse = await prisma.warehouse.findFirst({
        where: { code: { equals: warehouseCode.trim(), mode: "insensitive" }, isActive: true },
        select: { id: true, code: true, name: true },
      });
    } else if (rawWarehouseId) {
      warehouse = await prisma.warehouse.findUnique({
        where: { id: rawWarehouseId },
        select: { id: true, code: true, name: true },
      });
    }

    if (!warehouse) {
      return NextResponse.json(
        {
          success: false,
          error: "Gudang tidak ditemukan. Sertakan 'warehouseCode' yang valid (misal: 'WH-PLANT1', 'WH-PLANT2', 'WH-PPIC')",
        },
        { status: 404 }
      );
    }

    // 2. Resolve User Pembuat (Cari user role WAREHOUSE di gudang ini, atau admin sistem)
    let systemUser = await prisma.user.findFirst({
      where: { warehouseId: warehouse.id, isActive: true },
      select: { id: true, name: true },
    });
    if (!systemUser) {
      systemUser = await prisma.user.findFirst({
        where: { isActive: true },
        select: { id: true, name: true },
      });
    }
    if (!systemUser) {
      return NextResponse.json(
        { success: false, error: "Tidak ada user aktif di sistem untuk mencatat transaksi" },
        { status: 500 }
      );
    }

    // 3. Resolve Items & Validasi Stok
    const resolvedItems: Array<{
      item: {
        id: string;
        code: string;
        paintingCode: string | null;
        name: string;
        unit: string | null;
        packageUnit: string | null;
        packageSize: any;
      };
      packageQty: number;
      baseQty: number;
      notes?: string;
    }> = [];

    for (const rawItem of items) {
      const codeOrId = String(rawItem.itemCode || rawItem.itemId || rawItem.paintingCode || "").trim();
      const pkgQty = Number(rawItem.packageQty || 0);

      if (!codeOrId) {
        return NextResponse.json(
          { success: false, error: "Setiap baris item harus memiliki 'itemCode', 'paintingCode', atau 'itemId'" },
          { status: 400 }
        );
      }
      if (pkgQty <= 0) {
        return NextResponse.json(
          { success: false, error: `packageQty untuk item '${codeOrId}' harus bernilai positif (> 0)` },
          { status: 400 }
        );
      }

      const item = await prisma.item.findFirst({
        where: {
          OR: [
            { id: codeOrId },
            { code: { equals: codeOrId, mode: "insensitive" } },
            { paintingCode: { equals: codeOrId, mode: "insensitive" } },
          ],
          isActive: true,
        },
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

      if (!item) {
        return NextResponse.json(
          { success: false, error: `Item/chemical dengan kode '${codeOrId}' tidak ditemukan di database` },
          { status: 404 }
        );
      }

      const pkgSize = Number(item.packageSize ?? 1) || 1;
      const baseQty = Math.round(pkgQty * pkgSize * 100) / 100;

      // Validasi ketersediaan saldo stok gudang
      if (validateStock) {
        // a. Saldo awal
        const initStock = await prisma.itemInitialStock.findUnique({
          where: { itemId_warehouseId: { itemId: item.id, warehouseId: warehouse.id } },
          select: { packageQty: true },
        });
        const initPkg = Number(initStock?.packageQty || 0);

        // b. Total masuk
        const rcvAgg = await prisma.receivingDetail.aggregate({
          where: {
            itemId: item.id,
            receiving: {
              warehouseId: warehouse.id,
              status: { in: ["VERIFIED", "RECEIVED", "CLOSED"] },
            },
          },
          _sum: { qtyReceived: true },
        });
        const inBase = Number(rcvAgg._sum.qtyReceived || 0);
        const inPkg = pkgSize > 0 ? inBase / pkgSize : inBase;

        // c. Total keluar
        const outAgg = await prisma.stockOutgoingDetail.aggregate({
          where: {
            itemId: item.id,
            stockOutgoing: {
              warehouseId: warehouse.id,
              status: "COMPLETED",
            },
          },
          _sum: { packageQty: true },
        });
        const outPkg = Number(outAgg._sum.packageQty || 0);

        const currentBalance = Math.max(0, initPkg + inPkg - outPkg);

        if (pkgQty > currentBalance) {
          return NextResponse.json(
            {
              success: false,
              error: `Stok tidak mencukupi untuk ${item.code} (${item.name}) di gudang ${warehouse.name}. Saldo saat ini: ${currentBalance.toFixed(2)} ${item.packageUnit || "Pail"}, diminta: ${pkgQty} ${item.packageUnit || "Pail"}`,
              availableBalance: currentBalance,
              requestedQty: pkgQty,
            },
            { status: 400 }
          );
        }
      }

      resolvedItems.push({
        item,
        packageQty: pkgQty,
        baseQty,
        notes: rawItem.notes?.trim() || null,
      });
    }

    // 4. Generate Nomor Outgoing dan Simpan Transaksi
    const outNum = await nextNumber("stockOutgoing");
    const parsedIssuedAt = issuedAt ? new Date(issuedAt) : new Date();

    const createdOutgoing = await prisma.$transaction(async (tx) => {
      const outgoing = await tx.stockOutgoing.create({
        data: {
          outgoingNumber: outNum,
          warehouseId: warehouse.id,
          createdById: systemUser.id,
          department: department ? String(department).trim() : null,
          purpose: purpose ? String(purpose).trim() : "External Integration Outgoing",
          status: "COMPLETED",
          issuedAt: isNaN(parsedIssuedAt.getTime()) ? new Date() : parsedIssuedAt,
          details: {
            create: resolvedItems.map((r) => ({
              itemId: r.item.id,
              packageQty: r.packageQty,
              baseQty: r.baseQty,
              notes: r.notes,
            })),
          },
        },
        include: {
          warehouse: { select: { code: true, name: true } },
          details: {
            include: {
              item: { select: { code: true, paintingCode: true, name: true, unit: true, packageUnit: true } },
            },
          },
        },
      });

      return outgoing;
    });

    return NextResponse.json({
      success: true,
      message: `Berhasil mencatat pengeluaran chemical dengan nomor transaksi ${outNum}`,
      data: {
        outgoingId: createdOutgoing.id,
        outgoingNumber: createdOutgoing.outgoingNumber,
        issuedAt: createdOutgoing.issuedAt.toISOString(),
        warehouse: createdOutgoing.warehouse,
        department: createdOutgoing.department,
        purpose: createdOutgoing.purpose,
        items: createdOutgoing.details.map((d) => ({
          itemCode: d.item.code,
          paintingCode: d.item.paintingCode,
          itemName: d.item.name,
          packageQty: d.packageQty,
          packageUnit: d.item.packageUnit || "Pail",
          baseQty: Number(d.baseQty),
          unit: d.item.unit || "kg",
          notes: d.notes,
        })),
      },
    }, { status: 201 });
  } catch (error: any) {
    console.error("Error in POST /api/external/chemical-out:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memproses pengeluaran chemical" },
      { status: 500 }
    );
  }
}

