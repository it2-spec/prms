import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import SupplierDeliveriesClient, {
  DeliveryListItem,
} from "./SupplierDeliveriesClient";

export const dynamic = "force-dynamic";

export default async function SupplierDeliveriesPage() {
  const { user, dbUser } = await getSessionUser();
  if (!user || user.role !== "SUPPLIER" || !dbUser?.supplierId) redirect("/login");

  const rawDeliveries = await prisma.delivery.findMany({
    where: { supplierId: dbUser.supplierId },
    orderBy: { createdAt: "desc" },
    include: {
      purchaseOrder: {
        include: {
          warehouse: { select: { name: true } },
        },
      },
      details: { include: { item: true } },
      receivings: {
        orderBy: { receivedAt: "desc" },
        select: {
          id: true,
          receivingNumber: true,
          receivedAt: true,
          status: true,
        },
      },
    },
  });

  const deliveries: DeliveryListItem[] = rawDeliveries.map((d) => ({
    id: d.id,
    deliveryNumber: d.deliveryNumber,
    suratJalan: d.suratJalan,
    shipDate: d.shipDate.toISOString(),
    status: d.status,
    createdAt: d.createdAt.toISOString(),
    poId: d.purchaseOrderId,
    poNumber: d.purchaseOrder.poNumber,
    warehouseName: d.purchaseOrder.warehouse?.name || "-",
    notes: d.notes || null,
    itemCount: d.details.length,
    totalQty: d.details.reduce((sum, det) => sum + det.qty, 0),
    primaryUnit: d.details[0]?.item.unit || "Pcs",
    arrivedAt: d.receivings[0]?.receivedAt?.toISOString() ?? null,
    receivingsCount: d.receivings.length,
    receivings: d.receivings.map((r) => ({
      id: r.id,
      receivingNumber: r.receivingNumber,
      receivedAt: r.receivedAt.toISOString(),
      status: r.status,
    })),
    items: d.details.map((det) => ({
      name: det.item.name,
      code: det.item.code,
      qty: det.qty,
      unit: det.item.unit,
      packageUnit: det.item.packageUnit,
      packageSize: det.item.packageSize ? Number(det.item.packageSize) : null,
    })),
  }));

  return (
    <div className="w-full space-y-6 pb-10">
      <SupplierDeliveriesClient deliveries={deliveries} />
    </div>
  );
}
