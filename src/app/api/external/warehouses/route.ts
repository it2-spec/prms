import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateExternalApiKey } from "@/lib/external-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/external/warehouses
 * Mengambil daftar seluruh gudang aktif (Plant 1, Plant 2, PPIC Child Part, Production Prep)
 */
export async function GET(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const warehouses = await prisma.warehouse.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      total: warehouses.length,
      data: warehouses,
    });
  } catch (error: any) {
    console.error("Error in GET /api/external/warehouses:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data gudang" },
      { status: 500 }
    );
  }
}

