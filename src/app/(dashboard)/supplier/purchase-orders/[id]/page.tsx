import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import SupplierPoDetailClient, {
  SupplierPoDetailData,
  SupplierPOStage,
} from "./SupplierPoDetailClient";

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

export default async function SupplierPoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user, dbUser } = await getSessionUser();
  if (!user || user.role !== "SUPPLIER" || !dbUser?.supplierId) redirect("/login");

  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, name: true, contactPerson: true, stampImage: true } },
      warehouse: { select: { id: true, name: true } },
      createdBy: { select: { name: true, username: true } },
      details: {
        orderBy: { id: "asc" },
        include: { item: { select: { id: true, code: true, name: true, unit: true, description: true } } },
      },
      deliveries: {
        orderBy: { createdAt: "desc" },
        include: {
          details: {
            include: { item: { select: { code: true, name: true, unit: true } } },
          },
          receivings: { select: { id: true, receivingNumber: true, receivedAt: true } },
        },
      },
      receivings: {
        orderBy: { createdAt: "desc" },
        include: {
          warehouse: { select: { name: true } },
          details: {
            include: { item: { select: { code: true, name: true, unit: true } } },
          },
        },
      },
    },
  });

  if (!po || po.supplierId !== dbUser.supplierId) {
    notFound();
  }

  const totalOrderedQty = po.details.reduce((s, d) => s + d.qty, 0);
  const totalDeliveredQty = po.details.reduce((s, d) => s + d.deliveredQty, 0);
  const totalReceivedQty = po.details.reduce((s, d) => s + d.receivedQty, 0);
  const totalOutstanding = Math.max(0, totalOrderedQty - totalDeliveredQty);

  const stage = resolveSupplierStage({
    status: po.status,
    supplierAcceptedAt: po.supplierAcceptedAt,
    totalOrderedQty,
    totalDeliveredQty,
  });

  const isDeliverable =
    ["WAITING_DELIVERY", "PARTIALLY_DELIVERED", "SENT", "PARTIALLY_RECEIVED"].includes(po.status) &&
    totalOutstanding > 0;

  const data: SupplierPoDetailData = {
    id: po.id,
    poNumber: po.poNumber,
    poDate: po.poDate.toISOString(),
    expectedDelivery: po.expectedDelivery ? po.expectedDelivery.toISOString() : null,
    status: po.status,
    stage,
    isDeliverable,
    warehouseName: po.warehouse?.name ?? "Main Warehouse",
    department: po.department ?? null,
    purposeProject: po.purposeProject ?? null,
    notes: po.notes ?? null,
    createdByName: po.createdBy?.name ?? null,
    supplierName: po.supplier.name,
    defaultSignerName: user.name || po.supplier.contactPerson || "",
    defaultStampImage: po.supplier.stampImage ?? null,
    supplierAcceptedAt: po.supplierAcceptedAt ? po.supplierAcceptedAt.toISOString() : null,
    supplierAcceptedByName: po.supplierAcceptedByName ?? null,
    supplierAcceptedSignature: po.supplierAcceptedSignature ?? null,
    supplierAcceptedStamp: po.supplierAcceptedStamp ?? null,
    totalItems: po.details.length,
    totalOrderedQty,
    totalDeliveredQty,
    totalReceivedQty,
    totalOutstanding,
    primaryUnit: po.details[0]?.unit || po.details[0]?.item.unit || "unit",
    items: po.details.map((d) => ({
      id: d.id,
      code: d.item.code,
      name: d.item.name,
      spec: d.notes || d.item.description || "-",
      unit: d.unit || d.item.unit || "unit",
      qty: d.qty,
      deliveredQty: d.deliveredQty,
      receivedQty: d.receivedQty,
    })),
    deliveries: po.deliveries.map((del) => ({
      id: del.id,
      deliveryNumber: del.deliveryNumber,
      suratJalan: del.suratJalan,
      shipDate: del.shipDate.toISOString(),
      status: del.status,
      items: del.details.map((dd) => ({
        id: dd.id,
        code: dd.item.code,
        name: dd.item.name,
        qty: dd.qty,
        unit: dd.item.unit || "unit",
      })),
      receivingsCount: del.receivings.length,
    })),
    receivings: po.receivings.map((rec) => ({
      id: rec.id,
      receivingNumber: rec.receivingNumber,
      receivedAt: rec.receivedAt.toISOString(),
      status: rec.status,
      warehouseName: rec.warehouse?.name || "-",
      itemsCount: rec.details.length,
      totalQty: rec.details.reduce((s, r) => s + r.qtyReceived, 0),
    })),
  };

  return <SupplierPoDetailClient po={data} />;
}
