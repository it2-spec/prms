import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateExternalApiKey } from "@/lib/external-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/external/chemicals
 * Mengambil master data barang / chemical yang terdaftar di PRMS
 * Query params:
 *  - search: string (pencarian kode, painting code, nama)
 *  - department: string (e.g. "Painting 1", "Molding")
 *  - scope: PRODUCTION | INDIRECT | GENERAL
 *  - page: number (default: 1)
 *  - limit: number (default: 100, max: 500)
 */
export async function GET(request: Request) {
  const auth = validateExternalApiKey(request);
  if (!auth.isValid) return auth.unauthorizedResponse!;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const department = searchParams.get("department")?.trim();
    const scope = searchParams.get("scope")?.trim()?.toUpperCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "100", 10) || 100));
    const skip = (page - 1) * limit;

    const where: any = { isActive: true };

    if (scope && ["PRODUCTION", "INDIRECT", "GENERAL"].includes(scope)) {
      where.departmentScope = scope;
    }

    if (department) {
      where.departments = { has: department };
    }

    if (search) {
      where.OR = [
        { code: { contains: search, mode: "insensitive" } },
        { paintingCode: { contains: search, mode: "insensitive" } },
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.item.count({ where }),
      prisma.item.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ code: "asc" }],
        select: {
          id: true,
          code: true,
          paintingCode: true,
          name: true,
          unit: true,
          packageUnit: true,
          packageSize: true,
          lastUnitPrice: true,
          departmentScope: true,
          departments: true,
          description: true,
          createdAt: true,
        },
      }),
    ]);

    const formatted = items.map((it) => {
      const pkgSize = Number(it.packageSize ?? 1) || 1;
      return {
        id: it.id,
        code: it.code,
        paintingCode: it.paintingCode,
        name: it.name,
        unit: it.unit || "kg",
        packageUnit: it.packageUnit || "Pail",
        packageSize: pkgSize,
        lastUnitPrice: it.lastUnitPrice ? Number(it.lastUnitPrice) : null,
        departmentScope: it.departmentScope,
        departments: it.departments,
        description: it.description,
      };
    });

    return NextResponse.json({
      success: true,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: formatted,
    });
  } catch (error: any) {
    console.error("Error in GET /api/external/chemicals:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal mengambil data chemical" },
      { status: 500 }
    );
  }
}

