import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveQuotationFile, deleteQuotationFile } from "@/lib/quotation-storage";
import { writeAuditLog } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const quotations = await prisma.purchaseOrderQuotation.findMany({
      where: { purchaseOrderId: id },
      orderBy: [{ isSelected: "desc" }, { createdAt: "asc" }],
      include: {
        uploadedBy: { select: { name: true } },
      },
    });

    return NextResponse.json({
      quotations: quotations.map((q) => ({
        ...q,
        totalAmount: q.totalAmount !== null ? Number(q.totalAmount) : null,
        createdAt: q.createdAt.toISOString(),
      })),
    });
  } catch (err: any) {
    console.error("GET /api/purchase-orders/[id]/quotations error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load quotations." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let savedFilePath: string | null = null;
  try {
    const { id } = await params;
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING" || (user.approvalLevel && user.approvalLevel > 0)) {
      return NextResponse.json(
        { error: "Only Purchasing Staff may upload comparison quotations." },
        { status: 403 }
      );
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      select: {
        id: true,
        poNumber: true,
        status: true,
        approvedL2ById: true,
        currency: true,
      },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase Order not found." }, { status: 404 });
    }

    if (po.approvedL2ById || ["CLOSED", "CANCELLED"].includes(po.status)) {
      return NextResponse.json(
        {
          error:
            "Comparison quotations cannot be modified because the PO has already received final approval (L2), or is Closed/Cancelled.",
        },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const vendorName = String(formData.get("vendorName") ?? "").trim();
    const quotationNumber = String(formData.get("quotationNumber") ?? "").trim() || null;
    const totalAmountRaw = String(formData.get("totalAmount") ?? "").trim();
    const currency = (String(formData.get("currency") ?? "").trim() || po.currency || "IDR").toUpperCase();
    const isSelectedRaw = String(formData.get("isSelected") ?? "").trim().toLowerCase();
    const isSelected = isSelectedRaw === "true" || isSelectedRaw === "1";
    const notes = String(formData.get("notes") ?? "").trim() || null;

    if (!vendorName) {
      return NextResponse.json({ error: "Comparison vendor / supplier name is required." }, { status: 400 });
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Quotation file (PDF/image) is required." }, { status: 400 });
    }

    let parsedTotalAmount: number | null = null;
    if (totalAmountRaw !== "") {
      const n = Number(totalAmountRaw);
      if (!Number.isFinite(n) || n < 0) {
        return NextResponse.json({ error: "Invalid comparison price amount." }, { status: 400 });
      }
      parsedTotalAmount = n;
    }

    const saved = await saveQuotationFile(po.id, file);
    savedFilePath = saved.filePath;

    const created = await prisma.$transaction(async (tx) => {
      if (isSelected) {
        await tx.purchaseOrderQuotation.updateMany({
          where: { purchaseOrderId: po.id, isSelected: true },
          data: { isSelected: false },
        });
      }

      return tx.purchaseOrderQuotation.create({
        data: {
          purchaseOrderId: po.id,
          vendorName,
          quotationNumber,
          totalAmount: parsedTotalAmount,
          currency,
          isSelected,
          notes,
          fileName: saved.fileName,
          filePath: saved.filePath,
          mimeType: saved.mimeType,
          fileSize: saved.fileSize,
          uploadedById: user.id,
        },
        include: {
          uploadedBy: { select: { name: true } },
        },
      });
    });

    await writeAuditLog(
      user,
      "ADD_PO_QUOTATION",
      "PurchaseOrder",
      po.id,
      `Menambahkan quotation pembanding "${vendorName}" (${saved.fileName}) pada PO ${po.poNumber}`
    );

    return NextResponse.json(
      {
        quotation: {
          ...created,
          totalAmount: created.totalAmount !== null ? Number(created.totalAmount) : null,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (savedFilePath) {
      await deleteQuotationFile(savedFilePath);
    }
    console.error("POST /api/purchase-orders/[id]/quotations error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to upload comparison quotation." },
      { status: 500 }
    );
  }
}
