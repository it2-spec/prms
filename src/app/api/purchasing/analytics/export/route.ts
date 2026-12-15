import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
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

    const wb = new ExcelJS.Workbook();
    wb.creator = "SIMPUL Purchasing BI";
    wb.created = new Date();

    const styleHeader = (row: ExcelJS.Row) => {
      row.font = { bold: true, color: { argb: "FFFFFFFF" } };
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF14213D" },
      };
    };

    // Sheet 1: Ringkasan KPI
    const sKpi = wb.addWorksheet("Ringkasan KPI");
    sKpi.columns = [
      { header: "Metrik", key: "metric", width: 32 },
      { header: "Nilai", key: "value", width: 28 },
    ];
    styleHeader(sKpi.getRow(1));
    sKpi.addRows([
      {
        metric: "Rentang Tanggal",
        value: `${data.meta.resolvedRange.from || "Awal"} s/d ${data.meta.resolvedRange.to || "Sekarang"}`,
      },
      { metric: "Total Belanja PO Aktif", value: data.kpis.totalSpend },
      { metric: "Jumlah PO Aktif", value: data.kpis.activePoCount },
      { metric: "Realisasi Selesai (%)", value: `${data.kpis.completionRate}%` },
      { metric: "Outstanding Nilai Barang", value: data.kpis.outstandingValue },
      { metric: "Outstanding Unit Barang", value: data.kpis.outstandingUnits },
      { metric: "PR Menunggu PO", value: data.kpis.prWaitingPoCount },
      { metric: "Pengiriman Hari Ini", value: data.kpis.deliveriesToday },
    ]);

    // Sheet 2: Pembelian Supplier
    const sSup = wb.addWorksheet("Pembelian Supplier");
    sSup.columns = [
      { header: "Kode Supplier", key: "code", width: 16 },
      { header: "Nama Supplier", key: "name", width: 36 },
      { header: "Jumlah PO", key: "poCount", width: 14 },
      { header: "Total Belanja", key: "totalAmount", width: 22 },
      { header: "Porsi (%)", key: "sharePercent", width: 14 },
    ];
    styleHeader(sSup.getRow(1));
    sSup.addRows(data.supplierRanking);

    // Sheet 3: Belanja Departemen
    const sDept = wb.addWorksheet("Belanja Departemen");
    sDept.columns = [
      { header: "Departemen", key: "department", width: 28 },
      { header: "Jumlah PO", key: "poCount", width: 14 },
      { header: "Total Belanja", key: "totalAmount", width: 22 },
      { header: "Porsi (%)", key: "sharePercent", width: 14 },
    ];
    styleHeader(sDept.getRow(1));
    sDept.addRows(data.departmentSpend);

    // Sheet 4: Kenaikan Harga Barang
    const sPrice = wb.addWorksheet("Kenaikan Harga Barang");
    sPrice.columns = [
      { header: "Kode Barang", key: "code", width: 18 },
      { header: "Nama Barang", key: "name", width: 38 },
      { header: "Mata Uang", key: "currency", width: 12 },
      { header: "Harga Awal", key: "firstPrice", width: 18 },
      { header: "Harga Akhir", key: "latestPrice", width: 18 },
      { header: "Selisih", key: "deltaAmount", width: 18 },
      { header: "Perubahan (%)", key: "deltaPercent", width: 16 },
      { header: "Jumlah PO", key: "pointCount", width: 12 },
    ];
    styleHeader(sPrice.getRow(1));
    sPrice.addRows(data.priceAlerts);

    // Sheet 5: Performa Supplier
    const sPerf = wb.addWorksheet("Performa Supplier");
    sPerf.columns = [
      { header: "Kode Supplier", key: "code", width: 16 },
      { header: "Nama Supplier", key: "name", width: 36 },
      { header: "Total PO", key: "poCount", width: 12 },
      { header: "PO Terevaluasi OTD", key: "evaluatedCount", width: 20 },
      { header: "Tepat Waktu", key: "onTimeCount", width: 14 },
      { header: "OTD (%)", key: "otdRate", width: 14 },
      { header: "Rata-rata Lead Time (Hari)", key: "avgLeadTimeDays", width: 24 },
    ];
    styleHeader(sPerf.getRow(1));
    sPerf.addRows(data.supplierPerformance);

    // Sheet 6: Matriks Rekap 12 Bulan
    const sMatrix = wb.addWorksheet(`Matriks Rekap ${data.auditMatrix.year}`);
    sMatrix.columns = [
      { header: "Kode", key: "code", width: 14 },
      { header: "Supplier", key: "name", width: 32 },
      { header: "Mata Uang", key: "currency", width: 12 },
      { header: "Jan", key: "m1", width: 10 },
      { header: "Feb", key: "m2", width: 10 },
      { header: "Mar", key: "m3", width: 10 },
      { header: "Apr", key: "m4", width: 10 },
      { header: "Mei", key: "m5", width: 10 },
      { header: "Jun", key: "m6", width: 10 },
      { header: "Jul", key: "m7", width: 10 },
      { header: "Agu", key: "m8", width: 10 },
      { header: "Sep", key: "m9", width: 10 },
      { header: "Okt", key: "m10", width: 10 },
      { header: "Nov", key: "m11", width: 10 },
      { header: "Des", key: "m12", width: 10 },
      { header: "Total PO", key: "totalPoCount", width: 12 },
      { header: "Total Nilai", key: "totalAmount", width: 20 },
    ];
    styleHeader(sMatrix.getRow(1));
    sMatrix.addRows(
      data.auditMatrix.rows.map((r) => ({
        code: r.code,
        name: r.name,
        currency: r.currency,
        m1: r.months[0]?.poCount ?? 0,
        m2: r.months[1]?.poCount ?? 0,
        m3: r.months[2]?.poCount ?? 0,
        m4: r.months[3]?.poCount ?? 0,
        m5: r.months[4]?.poCount ?? 0,
        m6: r.months[5]?.poCount ?? 0,
        m7: r.months[6]?.poCount ?? 0,
        m8: r.months[7]?.poCount ?? 0,
        m9: r.months[8]?.poCount ?? 0,
        m10: r.months[9]?.poCount ?? 0,
        m11: r.months[10]?.poCount ?? 0,
        m12: r.months[11]?.poCount ?? 0,
        totalPoCount: r.totalPoCount,
        totalAmount: r.totalAmount,
      })),
    );

    const buffer = await wb.xlsx.writeBuffer();
    const todayStr = new Date().toISOString().slice(0, 10);

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="purchasing-analytics-${todayStr}.xlsx"`,
      },
    });
  } catch (err) {
    console.error("[GET /api/purchasing/analytics/export] Error:", err);
    return NextResponse.json(
      { error: "Failed to export analytics data" },
      { status: 500 },
    );
  }
}
