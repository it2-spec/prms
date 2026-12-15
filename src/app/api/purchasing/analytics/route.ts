import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getPurchasingAnalytics } from "@/lib/purchasing-analytics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const sp = req.nextUrl.searchParams;
    const data = await getPurchasingAnalytics({
      preset: sp.get("preset"),
      from: sp.get("from"),
      to: sp.get("to"),
      supplierId: sp.get("supplierId"),
      department: sp.get("department"),
      itemId: sp.get("itemId"),
      currency: sp.get("currency"),
      year: sp.get("year"),
    });

    return NextResponse.json(data);
  } catch (err) {
    console.error("[GET /api/purchasing/analytics] Error:", err);
    return NextResponse.json(
      { error: "Failed to load purchasing analytics data" },
      { status: 500 },
    );
  }
}
