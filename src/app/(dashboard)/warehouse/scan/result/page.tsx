import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import ReceivingForm from "./ReceivingForm";

export const dynamic = "force-dynamic";

export default async function ScanResultPage({
  searchParams,
}: {
  searchParams: Promise<{ delivery?: string }>;
}) {
  const params = await searchParams;
  const { user, dbUser } = await getSessionUser();
  if (!user || user.role !== "WAREHOUSE") redirect("/login");

  const deliveryNumber = params.delivery?.trim();
  if (!deliveryNumber) redirect("/warehouse/scan");

  const delivery = await prisma.delivery.findUnique({
    where: { deliveryNumber },
    include: {
      purchaseOrder: { include: { supplier: true, warehouse: true } },
      supplier: true,
      details: {
        include: { item: true, purchaseOrderDetail: true },
      },
      receivings: true,
    },
  });

  if (!delivery) notFound();

  const isWrongWarehouse = Boolean(
    delivery.purchaseOrder.warehouseId &&
      dbUser?.warehouseId &&
      delivery.purchaseOrder.warehouseId !== dbUser.warehouseId
  );

  const hasPendingReceiving = delivery.receivings.some((r) => r.status === "PENDING");

  const serializedDelivery = {
    id: delivery.id,
    deliveryNumber: delivery.deliveryNumber,
    status: delivery.status,
    poNumber: delivery.purchaseOrder.poNumber,
    supplierName: delivery.supplier.name,
    warehouseName: delivery.purchaseOrder.warehouse?.name || null,
    suratJalan: delivery.suratJalan,
    shipDate: delivery.shipDate.toISOString(),
    isWrongWarehouse,
    userWarehouseName: dbUser?.warehouse?.name || null,
    hasPendingReceiving,
    details: delivery.details.map((d) => ({
      id: d.id,
      qty: d.qty,
      unitPrice: Number(d.unitPrice),
      item: {
        id: d.item.id,
        name: d.item.name,
        code: d.item.code,
        unit: d.item.unit,
        packageUnit: d.item.packageUnit,
        packageSize: d.item.packageSize ? Number(d.item.packageSize) : null,
      },
      purchaseOrderDetail: {
        qty: d.purchaseOrderDetail.qty,
        receivedQty: d.purchaseOrderDetail.receivedQty,
        unitPrice: Number(d.purchaseOrderDetail.unitPrice),
      },
    })),
  };

  return (
    <div className="w-full max-w-4xl mx-auto pb-24 md:pb-10">
      <ReceivingForm
        delivery={serializedDelivery}
        warehouseId={dbUser?.warehouseId ?? ""}
      />
    </div>
  );
}
