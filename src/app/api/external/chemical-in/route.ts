import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateExternalApiKey } from "@/lib/external-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/external/chemical-in
 * Mengambil riwayat transaksi barang masuk (IN) / penerimaan gudang berdasarkan PO & Surat Jalan
 * Query params:
 *  - startDate: "YYYY-MM-DD" (filter tanggal diterima)
 *  - endDate: "YYYY-MM-DD"
 *  - warehouseCode: string (e.g. "WH-PLANT1", "WH-PLANT2", "WH-PPIC", "WH-PREP")
 *  - poNumber: string (nomor PO tertentu)
 *  - itemCode: string (kode part atau painting code)
 *  - page: number (default: 1)
 *  - limit: number (default: 50, max: 200)
 */
export async function GET(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const warehouseCode = searchParams.get("warehouseCode")?.trim();
    const poNumber = searchParams.get("poNumber")?.trim();
    const itemCode = searchParams.get("itemCode")?.trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const skip = (page - 1) * limit;

    const where: any = {
      status: { in: ["VERIFIED", "RECEIVED", "CLOSED"] },
    };

    if (startDate || endDate) {
      where.receivedAt = {};
      if (startDate) where.receivedAt.gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) where.receivedAt.lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    if (warehouseCode) {
      where.warehouse = {
        code: { equals: warehouseCode, mode: "insensitive" },
      };
    }

    if (poNumber) {
      where.purchaseOrder = {
        poNumber: { contains: poNumber, mode: "insensitive" },
      };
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

    const [total, receivings] = await Promise.all([
      prisma.receiving.count({ where }),
      prisma.receiving.findMany({
        where,
        skip,
        take: limit,
        orderBy: { receivedAt: "desc" },
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          purchaseOrder: {
            select: {
              id: true,
              poNumber: true,
              poDate: true,
              department: true,
              purposeProject: true,
              supplier: { select: { id: true, code: true, name: true } },
            },
          },
          delivery: {
            select: {
              deliveryNumber: true,
              suratJalan: true,
              shipDate: true,
            },
          },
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

    const formatted = receivings.map((r) => ({
      receivingId: r.id,
      receivingNumber: r.receivingNumber,
      receivedAt: r.receivedAt.toISOString(),
      status: r.status,
      warehouse: {
        id: r.warehouse.id,
        code: r.warehouse.code,
        name: r.warehouse.name,
      },
      purchaseOrder: {
        id: r.purchaseOrder.id,
        poNumber: r.purchaseOrder.poNumber,
        poDate: r.purchaseOrder.poDate?.toISOString().split("T")[0] || null,
        department: r.purchaseOrder.department,
        purposeProject: r.purchaseOrder.purposeProject,
      },
      supplier: {
        id: r.purchaseOrder.supplier.id,
        code: r.purchaseOrder.supplier.code,
        name: r.purchaseOrder.supplier.name,
      },
      delivery: {
        deliveryNumber: r.delivery?.deliveryNumber || null,
        suratJalan: r.delivery?.suratJalan || null,
        shipDate: r.delivery?.shipDate?.toISOString().split("T")[0] || null,
      },
      items: r.details.map((d) => {
        const pkgSize = Number(d.item.packageSize ?? 1) || 1;
        const pkgQtyReceived = pkgSize > 0 ? d.qtyReceived / pkgSize : d.qtyReceived;
        return {
          itemId: d.item.id,
          itemCode: d.item.code,
          paintingCode: d.item.paintingCode,
          itemName: d.item.name,
          unit: d.item.unit || "kg",
          packageUnit: d.item.packageUnit || "Pail",
          packageSize: pkgSize,
          qtyOrdered: d.qtyOrdered,
          qtyDelivered: d.qtyDelivered,
          qtyReceived: d.qtyReceived, // Base unit (kg/ltr/pcs)
          packageQtyReceived: Math.round(pkgQtyReceived * 100) / 100, // Packaging unit (Pail/Can)
          notes: d.notes,
        };
      }),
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
    console.error("Error in GET /api/external/chemical-in:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data chemical in" },
      { status: 500 }
    );
  }
}

