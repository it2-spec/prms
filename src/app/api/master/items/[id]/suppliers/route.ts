import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const supplierId = String(body?.supplierId ?? "").trim();
    const unitPrice = Math.max(0, Number(body?.unitPrice) || 0);

    if (!supplierId) {
      return NextResponse.json({ error: "Supplier wajib dipilih" }, { status: 400 });
    }

    const [item, supplier] = await Promise.all([
      prisma.item.findUnique({ where: { id }, select: { id: true } }),
      prisma.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }),
    ]);

    if (!item) {
      return NextResponse.json({ error: "Item tidak ditemukan" }, { status: 404 });
    }
    if (!supplier) {
      return NextResponse.json({ error: "Supplier tidak ditemukan" }, { status: 404 });
    }

    await prisma.supplierItemQuality.upsert({
      where: {
        supplierId_itemId: {
          supplierId,
          itemId: id,
        },
      },
      update: { unitPrice },
      create: {
        supplierId,
        itemId: id,
        unitPrice,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("POST /api/master/items/[id]/suppliers error:", err);
    return NextResponse.json(
      { error: err?.message || "Gagal menambahkan supplier ke item" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(req.url);
    let supplierId = searchParams.get("supplierId")?.trim() || "";
    if (!supplierId) {
      const body = await req.json().catch(() => null);
      supplierId = String(body?.supplierId ?? "").trim();
    }

    if (!supplierId) {
      return NextResponse.json({ error: "supplierId wajib disertakan" }, { status: 400 });
    }

    await prisma.supplierItemQuality.deleteMany({
      where: {
        itemId: id,
        supplierId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/master/items/[id]/suppliers error:", err);
    return NextResponse.json(
      { error: err?.message || "Gagal menghapus relasi supplier" },
      { status: 500 }
    );
  }
}
