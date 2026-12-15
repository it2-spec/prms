import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    const allowedRoles = ["PURCHASING", "ADMIN_PRODUKSI", "ADMIN_INDIRECT", "DEPT_APPROVER", "WAREHOUSE"];
    if (!user || !allowedRoles.includes(user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scopeParam = searchParams.get("scope"); // "PRODUCTION" | "INDIRECT" | "GENERAL"
    const departmentParam = searchParams.get("department")?.trim(); // e.g. "Molding", "Painting 1", "Painting 2", "Plating"
    const strictDepartment = searchParams.get("strictDepartment") === "true";
    const includeSuppliers = searchParams.get("includeSuppliers") === "true";

    const where: any = { isActive: true };

    if (departmentParam) {
      where.AND = [
        ...(where.AND || []),
        strictDepartment
          ? { departments: { has: departmentParam } }
          : {
              OR: [
                { departments: { has: departmentParam } },
                { departments: { isEmpty: true } },
              ],
            },
      ];
    }

    if (user.role === "ADMIN_PRODUKSI" || scopeParam === "PRODUCTION") {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { departmentScope: "PRODUCTION" },
            { departmentScope: "GENERAL" },
            { departmentScope: null },
          ],
        },
      ];
    } else if (user.role === "ADMIN_INDIRECT" || scopeParam === "INDIRECT") {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { departmentScope: "INDIRECT" },
            { departmentScope: "GENERAL" },
            { departmentScope: null },
          ],
        },
      ];
    }

    const items = await prisma.item.findMany({
      where,
      orderBy: { code: "asc" },
      include: {
        _count: { select: { priceHistories: true } },
      },
    });

    const isPurchasing = user.role === "PURCHASING";

    type ItemSupplierSummary = {
      supplierId: string;
      code: string;
      name: string;
      poCount: number;
      lastUnitPrice: number | null;
      currency: "IDR" | "JPY" | "USD";
      lastPoDate: string | null;
      lastPoNumber: string | null;
      isManualLink: boolean;
    };

    const suppliersByItem = new Map<string, ItemSupplierSummary[]>();

    if (includeSuppliers && isPurchasing && items.length > 0) {
      const itemIds = items.map((i) => i.id);

      const [manualLinks, poStats] = await Promise.all([
        prisma.supplierItemQuality.findMany({
          where: { itemId: { in: itemIds } },
          include: {
            supplier: { select: { id: true, code: true, name: true } },
          },
        }),
        prisma.$queryRaw<
          Array<{
            itemId: string;
            supplierId: string;
            supplierCode: string;
            supplierName: string;
            poCount: number;
            lastPoDate: Date | null;
            lastUnitPrice: number | null;
            lastPoNumber: string | null;
            currency: string | null;
          }>
        >`
          SELECT
            pod."itemId"                                                            AS "itemId",
            po."supplierId"                                                        AS "supplierId",
            s.code                                                                 AS "supplierCode",
            s.name                                                                 AS "supplierName",
            COUNT(DISTINCT po.id)::int                                             AS "poCount",
            MAX(po."poDate")                                                       AS "lastPoDate",
            (ARRAY_AGG(pod."unitPrice" ORDER BY po."poDate" DESC, po."createdAt" DESC))[1]::double precision AS "lastUnitPrice",
            (ARRAY_AGG(po."poNumber"  ORDER BY po."poDate" DESC, po."createdAt" DESC))[1]                    AS "lastPoNumber",
            (ARRAY_AGG(po.currency    ORDER BY po."poDate" DESC, po."createdAt" DESC))[1]                    AS "currency"
          FROM "PurchaseOrderDetail" pod
          INNER JOIN "PurchaseOrder" po ON po.id = pod."purchaseOrderId"
          INNER JOIN "Supplier" s       ON s.id = po."supplierId"
          WHERE po.status::text <> 'CANCELLED'
            AND pod."itemId" = ANY(${itemIds}::text[])
          GROUP BY pod."itemId", po."supplierId", s.code, s.name
        `,
      ]);

      const mapPerItem = new Map<string, Map<string, ItemSupplierSummary>>();

      for (const row of poStats) {
        let supMap = mapPerItem.get(row.itemId);
        if (!supMap) {
          supMap = new Map();
          mapPerItem.set(row.itemId, supMap);
        }
        const curCode = (row.currency || "IDR").toUpperCase();
        const normalizedCur: "IDR" | "JPY" | "USD" =
          curCode === "JPY" ? "JPY" : curCode === "USD" ? "USD" : "IDR";
        supMap.set(row.supplierId, {
          supplierId: row.supplierId,
          code: row.supplierCode,
          name: row.supplierName,
          poCount: Number(row.poCount) || 0,
          lastUnitPrice: row.lastUnitPrice != null ? Number(row.lastUnitPrice) : null,
          currency: normalizedCur,
          lastPoDate: row.lastPoDate ? new Date(row.lastPoDate).toISOString() : null,
          lastPoNumber: row.lastPoNumber ?? null,
          isManualLink: false,
        });
      }

      for (const link of manualLinks) {
        let supMap = mapPerItem.get(link.itemId);
        if (!supMap) {
          supMap = new Map();
          mapPerItem.set(link.itemId, supMap);
        }
        const existing = supMap.get(link.supplierId);
        const manualPrice = Number(link.unitPrice);
        if (existing) {
          existing.isManualLink = true;
          if (existing.lastUnitPrice == null && manualPrice > 0) {
            existing.lastUnitPrice = manualPrice;
          }
        } else {
          supMap.set(link.supplierId, {
            supplierId: link.supplier.id,
            code: link.supplier.code,
            name: link.supplier.name,
            poCount: 0,
            lastUnitPrice: manualPrice > 0 ? manualPrice : null,
            currency: "IDR",
            lastPoDate: null,
            lastPoNumber: null,
            isManualLink: true,
          });
        }
      }

      for (const [itemId, supMap] of mapPerItem.entries()) {
        suppliersByItem.set(
          itemId,
          Array.from(supMap.values()).sort(
            (a, b) => b.poCount - a.poCount || a.name.localeCompare(b.name)
          )
        );
      }
    }

    const sanitizedItems = items.map((item) => {
      if (!isPurchasing) {
        return {
          ...item,
          lastUnitPrice: null,
        };
      }
      return includeSuppliers
        ? { ...item, suppliers: suppliersByItem.get(item.id) ?? [] }
        : item;
    });

    return NextResponse.json(sanitizedItems);
  } catch (err: any) {
    console.error("GET /api/master/items error:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}



export async function POST(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const { code, paintingCode, name, unit, packageUnit, packageSize, lastUnitPrice, description, departmentScope, departments } = body;

    if (!code || !name) {
      return NextResponse.json({ error: "Item Code & Name are required" }, { status: 400 });
    }

    const existing = await prisma.item.findUnique({ where: { code: code.trim() } });
    if (existing) {
      return NextResponse.json({ error: `Item code '${code}' is already in use` }, { status: 400 });
    }

    const item = await prisma.item.create({
      data: {
        code: code.trim(),
        paintingCode: paintingCode?.trim() || null,
        name: name.trim(),
        unit: unit?.trim() || "kg",
        packageUnit: packageUnit?.trim() || null,
        packageSize: packageSize ? Number(packageSize) : null,
        lastUnitPrice: lastUnitPrice ? Number(lastUnitPrice) : null,
        description: description?.trim() || null,
        departmentScope: departmentScope || "GENERAL",
        departments: Array.isArray(departments) ? departments : [],
        isActive: true,
      },
    });

    if (item.lastUnitPrice != null) {
      await prisma.itemPriceHistory.create({
        data: {
          itemId: item.id,
          oldUnitPrice: null,
          newUnitPrice: Number(item.lastUnitPrice),
          source: `Initial Manual Entry (${user.name})`,
        },
      });
    }

    await writeAuditLog(user, "CREATE_ITEM", "Item", item.id, `Create Item ${item.code} - ${item.name}`);

    return NextResponse.json(item);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const { id, code, paintingCode, name, unit, packageUnit, packageSize, lastUnitPrice, description, isActive, departmentScope, departments } = body;

    if (!id || !code || !name) {
      return NextResponse.json({ error: "Incomplete item data" }, { status: 400 });
    }

    const currentItem = await prisma.item.findUnique({ where: { id } });
    if (!currentItem) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const oldPrice = currentItem.lastUnitPrice ? Number(currentItem.lastUnitPrice) : null;
    const newPrice = lastUnitPrice !== undefined && lastUnitPrice !== "" && lastUnitPrice !== null
      ? Number(lastUnitPrice)
      : null;

    const updated = await prisma.item.update({
      where: { id },
      data: {
        code: code.trim(),
        paintingCode: paintingCode !== undefined ? (paintingCode?.trim() || null) : undefined,
        name: name.trim(),
        unit: unit?.trim() || "kg",
        packageUnit: packageUnit?.trim() || null,
        packageSize: packageSize ? Number(packageSize) : null,
        lastUnitPrice: lastUnitPrice !== undefined ? newPrice : undefined,
        description: description?.trim() || null,
        departmentScope: departmentScope !== undefined ? departmentScope : undefined,
        departments: departments !== undefined ? (Array.isArray(departments) ? departments : []) : undefined,
        isActive: Boolean(isActive),
      },
    });


    // Record price change history if price is updated manually
    if (newPrice != null && (oldPrice === null || Math.abs(oldPrice - newPrice) > 0.01)) {
      await prisma.itemPriceHistory.create({
        data: {
          itemId: id,
          oldUnitPrice: oldPrice,
          newUnitPrice: newPrice,
          source: `Update Manual (${user.name})`,
        },
      });
    }

    await writeAuditLog(user, "UPDATE_ITEM", "Item", updated.id, `Update Item ${updated.code}`);

    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID item wajib disertakan" }, { status: 400 });

    const item = await prisma.item.findUnique({
      where: { id },
      include: {
        poDetails: {
          include: {
            purchaseOrder: {
              select: {
                id: true,
                poNumber: true,
                status: true,
                poDate: true,
                supplier: { select: { name: true } },
              },
            },
          },
        },
        deliveryDetails: {
          include: {
            delivery: {
              select: {
                id: true,
                deliveryNumber: true,
                suratJalan: true,
                shipDate: true,
              },
            },
          },
        },
        receivingDetails: {
          include: {
            receiving: {
              select: {
                id: true,
                receivingNumber: true,
                receivedAt: true,
              },
            },
          },
        },
        prerequestDetails: true,
      },
    });

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const linkedPos = item.poDetails.map((pd) => ({
      id: pd.purchaseOrder.id,
      poNumber: pd.purchaseOrder.poNumber,
      status: pd.purchaseOrder.status,
      poDate: pd.purchaseOrder.poDate,
      supplierName: pd.purchaseOrder.supplier.name,
      qty: pd.qty,
    }));

    const linkedDeliveries = item.deliveryDetails.map((dd) => ({
      id: dd.delivery.id,
      deliveryNumber: dd.delivery.deliveryNumber,
      suratJalan: dd.delivery.suratJalan,
      shipDate: dd.delivery.shipDate,
      qty: dd.qty,
    }));

    const linkedReceivings = item.receivingDetails.map((rd) => ({
      id: rd.receiving.id,
      receivingNumber: rd.receiving.receivingNumber,
      receivedAt: rd.receiving.receivedAt,
      qty: rd.qtyReceived,
    }));

    const hasRealTransactions =
      linkedPos.length > 0 || linkedDeliveries.length > 0 || linkedReceivings.length > 0;

    if (hasRealTransactions) {
      return NextResponse.json(
        {
          error: `Item "${item.code} — ${item.name}" cannot be deleted because it is still referenced in active transaction history.`,
          transactions: {
            purchaseOrders: linkedPos,
            deliveries: linkedDeliveries,
            receivings: linkedReceivings,
          },
        },
        { status: 400 }
      );
    }

    // Jika hanya ada sisa dummy prerequestDetails (tanpa transaksi PO riil), bersihkan relasi tersebut
    if (item.prerequestDetails.length > 0) {
      await prisma.purchaseRequestDetail.deleteMany({ where: { itemId: id } });
    }

    const deleted = await prisma.item.delete({ where: { id } });
    await writeAuditLog(user, "DELETE_ITEM", "Item", id, `Delete Item ${deleted.code} - ${deleted.name}`);

    return NextResponse.json({ success: true, message: `Item ${deleted.code} deleted successfully` });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to delete item" }, { status: 500 });
  }
}
