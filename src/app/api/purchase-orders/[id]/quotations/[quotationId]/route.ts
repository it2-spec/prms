import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteQuotationFile } from "@/lib/quotation-storage";
import { writeAuditLog } from "@/lib/utils";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; quotationId: string }> }
) {
  try {
    const { id, quotationId } = await params;
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING" || (user.approvalLevel && user.approvalLevel > 0)) {
      return NextResponse.json(
        { error: "Hanya Staff Purchasing yang dapat mengubah status quotation." },
        { status: 403 }
      );
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      select: { id: true, poNumber: true, status: true, approvedL2ById: true },
    });
    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found." }, { status: 404 });
    }
    if (po.approvedL2ById || ["CLOSED", "CANCELLED"].includes(po.status)) {
      return NextResponse.json(
        { error: "Quotations cannot be modified after final PO approval (L2) or when Closed/Cancelled." },
        { status: 400 }
      );
    }

    const existing = await prisma.purchaseOrderQuotation.findFirst({
      where: { id: quotationId, purchaseOrderId: po.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const nextSelected = Boolean(body?.isSelected);

    const updated = await prisma.$transaction(async (tx) => {
      if (nextSelected) {
        await tx.purchaseOrderQuotation.updateMany({
          where: { purchaseOrderId: po.id, id: { not: quotationId }, isSelected: true },
          data: { isSelected: false },
        });
      }
      return tx.purchaseOrderQuotation.update({
        where: { id: quotationId },
        data: { isSelected: nextSelected },
      });
    });

    return NextResponse.json({
      quotation: {
        ...updated,
        totalAmount: updated.totalAmount !== null ? Number(updated.totalAmount) : null,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err: any) {
    console.error("PATCH /api/purchase-orders/[id]/quotations/[quotationId] error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update quotation." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; quotationId: string }> }
) {
  try {
    const { id, quotationId } = await params;
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING" || (user.approvalLevel && user.approvalLevel > 0)) {
      return NextResponse.json(
        { error: "Only Purchasing Staff may delete comparison quotations." },
        { status: 403 }
      );
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      select: { id: true, poNumber: true, status: true, approvedL2ById: true },
    });
    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found." }, { status: 404 });
    }
    if (po.approvedL2ById || ["CLOSED", "CANCELLED"].includes(po.status)) {
      return NextResponse.json(
        { error: "Quotations cannot be deleted after final PO approval (L2) or when Closed/Cancelled." },
        { status: 400 }
      );
    }

    const existing = await prisma.purchaseOrderQuotation.findFirst({
      where: { id: quotationId, purchaseOrderId: po.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
    }

    await prisma.purchaseOrderQuotation.delete({
      where: { id: quotationId },
    });

    await deleteQuotationFile(existing.filePath);

    await writeAuditLog(
      user,
      "DELETE_PO_QUOTATION",
      "PurchaseOrder",
      po.id,
      `Deleted comparison quotation "${existing.vendorName}" (${existing.fileName}) from PO ${po.poNumber}`
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/purchase-orders/[id]/quotations/[quotationId] error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete quotation." },
      { status: 500 }
    );
  }
}
