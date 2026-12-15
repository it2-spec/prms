import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import SupplierPoTableClient, {
  SupplierPOItem,
  SupplierPOStage,
} from "./SupplierPoTableClient";

export const dynamic = "force-dynamic";

function resolveSupplierStage(params: {
  status: string;
  supplierAcceptedAt: Date | null;
  totalOrderedQty: number;
  totalDeliveredQty: number;
}): SupplierPOStage {
  const { status, supplierAcceptedAt, totalOrderedQty, totalDeliveredQty } = params;
  if (status === "CLOSED" || status === "RECEIVED") {
    return "COMPLETED";
  }
  if (status === "CANCELLED") {
    return "CANCELLED";
  }
  if (!supplierAcceptedAt) {
    return "NEEDS_CONFIRMATION";
  }
  if (totalDeliveredQty < totalOrderedQty) {
    return "READY_TO_SHIP";
  }
  return "IN_DELIVERY";
}

export default async function SupplierPurchaseOrdersPage() {
  const { user, dbUser } = await getSessionUser();
  if (!user || user.role !== "SUPPLIER" || !dbUser?.supplierId) redirect("/login");

  const rawPOs = await prisma.purchaseOrder.findMany({
    where: {
      supplierId: dbUser.supplierId,
      status: { not: "DRAFT" },
    },
    orderBy: [{ poDate: "desc" }, { createdAt: "desc" }],
    include: {
      warehouse: { select: { id: true, name: true } },
      deliveries: {
        orderBy: { shipDate: "desc" },
        select: {
          id: true,
          deliveryNumber: true,
          suratJalan: true,
          shipDate: true,
          status: true,
        },
      },
      details: {
        orderBy: { id: "asc" },
        include: {
          item: {
            select: {
              id: true,
              name: true,
              code: true,
              unit: true,
            },
          },
        },
      },
    },
  });

  const purchaseOrders: SupplierPOItem[] = rawPOs.map((po) => {
    const totalOrderedQty = po.details.reduce((sum, d) => sum + d.qty, 0);
    const totalDeliveredQty = po.details.reduce((sum, d) => sum + d.deliveredQty, 0);
    const totalReceivedQty = po.details.reduce((sum, d) => sum + d.receivedQty, 0);
    const outstandingQty = Math.max(0, totalOrderedQty - totalDeliveredQty);

    const stage = resolveSupplierStage({
      status: po.status,
      supplierAcceptedAt: po.supplierAcceptedAt,
      totalOrderedQty,
      totalDeliveredQty,
    });

    const isDeliverable =
      ["WAITING_DELIVERY", "PARTIALLY_DELIVERED", "SENT", "PARTIALLY_RECEIVED"].includes(po.status) &&
      outstandingQty > 0;

    return {
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate.toISOString(),
      status: po.status,
      stage,
      notes: po.notes,
      warehouseName: po.warehouse?.name ?? "Main Warehouse",
      totalItems: po.details.length,
      totalOrderedQty,
      totalDeliveredQty,
      totalReceivedQty,
      outstandingQty,
      isDeliverable,
      supplierAcceptedAt: po.supplierAcceptedAt ? po.supplierAcceptedAt.toISOString() : null,
      supplierAcceptedByName: po.supplierAcceptedByName,
      primaryUnit: po.details[0]?.unit || po.details[0]?.item.unit || "unit",
      items: po.details.map((d) => ({
        id: d.id,
        name: d.item.name,
        code: d.item.code,
        qty: d.qty,
        deliveredQty: d.deliveredQty,
        receivedQty: d.receivedQty,
        unit: d.unit || d.item.unit,
      })),
      deliveries: po.deliveries.map((del) => ({
        id: del.id,
        deliveryNumber: del.deliveryNumber,
        suratJalan: del.suratJalan,
        shipDate: del.shipDate.toISOString(),
        status: del.status,
      })),
    };
  });

  return (
    <SupplierPoTableClient
      supplierName={dbUser.supplier?.name ?? "Supplier"}
      purchaseOrders={purchaseOrders}
    />
  );
}
