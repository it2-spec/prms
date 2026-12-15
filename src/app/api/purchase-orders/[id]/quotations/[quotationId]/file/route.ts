import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readQuotationFile } from "@/lib/quotation-storage";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; quotationId: string }> }
) {
  try {
    const { id, quotationId } = await params;
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const quotation = await prisma.purchaseOrderQuotation.findFirst({
      where: {
        id: quotationId,
        purchaseOrderId: id,
      },
    });

    if (!quotation) {
      return NextResponse.json({ error: "Quotation file not found." }, { status: 404 });
    }

    const buffer = await readQuotationFile(quotation.filePath);
    const isDownload = req.nextUrl.searchParams.get("download") === "1";
    const safeDownloadName = quotation.fileName.replace(/["\\\r\n]/g, "_");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": quotation.mimeType,
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeDownloadName}"`,
        "Cache-Control": "private, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err: any) {
    if (err?.code === "ENOENT") {
      return NextResponse.json({ error: "Physical quotation file not found on server." }, { status: 404 });
    }
    console.error("GET /api/purchase-orders/[id]/quotations/[quotationId]/file error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to read quotation file." },
      { status: 500 }
    );
  }
}
