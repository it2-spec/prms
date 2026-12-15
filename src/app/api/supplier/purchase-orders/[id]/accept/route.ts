import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/utils";
import { notifySupplierAcceptedPo } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { user, dbUser } = await getSessionUser();

    if (!user || user.role !== "SUPPLIER" || !dbUser?.supplierId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { signerName, signatureImage, stampImage, saveStampAsDefault } = body;

    if (!signerName || !signerName.trim()) {
      return NextResponse.json({ error: "Signer name is required" }, { status: 400 });
    }
    if (!signatureImage || !signatureImage.startsWith("data:image/")) {
      return NextResponse.json({ error: "Invalid signature format" }, { status: 400 });
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { supplier: true },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found" }, { status: 404 });
    }

    if (po.supplierId !== dbUser.supplierId) {
      return NextResponse.json(
        { error: "Access denied. This PO does not belong to your company." },
        { status: 403 }
      );
    }

    const resolvedStamp =
      typeof stampImage === "string" && stampImage.startsWith("data:image/")
        ? stampImage
        : po.supplier.stampImage ?? "";

    if (!resolvedStamp || !resolvedStamp.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Supplier company stamp is required." },
        { status: 400 }
      );
    }

    if (resolvedStamp.length > 2_500_000) {
      return NextResponse.json(
        { error: "Stamp image is too large. Please use a file up to 5 MB." },
        { status: 400 }
      );
    }

    const shouldSaveDefault = saveStampAsDefault !== false;
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierAcceptedAt: now,
          supplierAcceptedByName: signerName.trim(),
          supplierAcceptedSignature: signatureImage,
          supplierAcceptedStamp: resolvedStamp,
        },
      });

      if (shouldSaveDefault) {
        await tx.supplier.update({
          where: { id: po.supplierId },
          data: { stampImage: resolvedStamp },
        });
      }
    });

    await writeAuditLog(
      user,
      "SUPPLIER_ACCEPT_PO",
      "PurchaseOrder",
      po.id,
      `Supplier ${po.supplier.name} (${signerName}) accepted & signed PO ${po.poNumber} with company stamp`
    );

    // Send In-App & Web Push notification to Purchasing
    await notifySupplierAcceptedPo({
      poId: po.id,
      poNumber: po.poNumber,
      supplierName: po.supplier.name,
      signerName: signerName.trim(),
      createdById: po.createdById,
    });

    revalidatePath(`/supplier/purchase-orders/${id}`);
    revalidatePath(`/supplier/purchase-orders`);
    revalidatePath(`/purchasing/purchase-orders/${id}`);
    revalidatePath(`/purchasing/purchase-orders/${id}/print`);

    return NextResponse.json({
      success: true,
      message: "PO successfully accepted and signed.",
      acceptedAt: now.toISOString(),
      acceptedByName: signerName.trim(),
    });
  } catch (error: any) {
    console.error("[POST /api/supplier/purchase-orders/[id]/accept] Error:", error);
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
