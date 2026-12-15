import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const PRODUCTION_DEPTS = new Set(["Molding", "Plating", "Painting 1", "Painting 2"]);
const INDIRECT_DEPTS = new Set([
  "PP,QC,QA",
  "Assembly",
  "PPIC & Logistics",
  "Maintenance",
  "HR GA",
]);

function normalizeDepartment(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (
    trimmed === "PP" ||
    trimmed === "QC" ||
    trimmed === "QA" ||
    trimmed === "Production Preparation"
  ) {
    return "PP,QC,QA";
  }
  if (trimmed === "PPIC" || trimmed === "PPIC & Logistics") {
    return "PPIC & Logistics";
  }
  if (trimmed === "GA / HR" || trimmed === "HR GA") {
    return "HR GA";
  }
  return trimmed;
}

function deriveScope(departments: string[]): "PRODUCTION" | "INDIRECT" | "GENERAL" {
  if (departments.length === 0) return "GENERAL";
  if (departments.every((d) => PRODUCTION_DEPTS.has(d))) return "PRODUCTION";
  if (departments.every((d) => INDIRECT_DEPTS.has(d))) return "INDIRECT";
  return "GENERAL";
}

async function main() {
  const poDetails = await prisma.purchaseOrderDetail.findMany({
    where: {
      purchaseOrder: {
        status: { not: "CANCELLED" },
      },
    },
    select: {
      itemId: true,
      purchaseOrder: {
        select: { department: true },
      },
    },
  });

  const itemDeptMap = new Map<string, Set<string>>();
  for (const row of poDetails) {
    const normalized = normalizeDepartment(row.purchaseOrder?.department);
    if (!row.itemId || !normalized) continue;
    let set = itemDeptMap.get(row.itemId);
    if (!set) {
      set = new Set<string>();
      itemDeptMap.set(row.itemId, set);
    }
    set.add(normalized);
  }

  const allItems = await prisma.item.findMany({
    select: { id: true, departments: true },
  });

  let updatedCount = 0;
  for (const item of allItems) {
    const discovered = itemDeptMap.get(item.id);
    if (!discovered || discovered.size === 0) continue;

    const merged = Array.from(new Set([...(item.departments || []), ...discovered])).sort();
    const scope = deriveScope(merged);

    await prisma.item.update({
      where: { id: item.id },
      data: {
        departments: merged,
        departmentScope: scope,
      },
    });
    updatedCount++;
  }

  const afterItems = await prisma.item.findMany({
    where: { isActive: true },
    select: { departments: true, departmentScope: true },
  });

  const deptCounts: Record<string, number> = {};
  const scopeCounts: Record<string, number> = {};
  let untaggedCount = 0;

  for (const it of afterItems) {
    const sc = it.departmentScope ?? "NULL";
    scopeCounts[sc] = (scopeCounts[sc] || 0) + 1;
    if (!it.departments || it.departments.length === 0) {
      untaggedCount++;
    } else {
      for (const d of it.departments) {
        deptCounts[d] = (deptCounts[d] || 0) + 1;
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        totalActiveItems: afterItems.length,
        updatedCount,
        untaggedCount,
        scopeCounts,
        deptCounts,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error("Backfill error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
