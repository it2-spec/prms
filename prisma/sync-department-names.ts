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

function normalizeDept(raw: string): string {
  const trimmed = raw.trim();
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

function normalizeList(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const norm = normalizeDept(raw);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

async function main() {
  // 1. Sync Item.departments
  const items = await prisma.item.findMany({
    where: { NOT: { departments: { isEmpty: true } } },
    select: { id: true, departments: true, departmentScope: true },
  });

  let updatedItems = 0;
  for (const item of items) {
    const nextDepts = normalizeList(item.departments);
    const nextScope = deriveScope(nextDepts);
    const changed =
      nextDepts.length !== item.departments.length ||
      nextDepts.some((d, i) => d !== item.departments[i]) ||
      nextScope !== item.departmentScope;

    if (changed) {
      await prisma.item.update({
        where: { id: item.id },
        data: { departments: nextDepts, departmentScope: nextScope },
      });
      updatedItems++;
    }
  }

  // 2. Sync User.departments
  const users = await prisma.user.findMany({
    where: { NOT: { departments: { isEmpty: true } } },
    select: { id: true, username: true, role: { select: { name: true } }, departments: true },
  });

  let updatedUsers = 0;
  for (const user of users) {
    let nextDepts = normalizeList(user.departments);
    if (user.role.name === "ADMIN_INDIRECT") {
      // Ensure indirect admin covers the canonical 5 indirect depts if they previously had all legacy indirect depts
      const canonicalIndirect = [
        "PP,QC,QA",
        "Assembly",
        "PPIC & Logistics",
        "Maintenance",
        "HR GA",
      ];
      const hasAllOld =
        nextDepts.includes("PP,QC,QA") &&
        nextDepts.includes("Assembly") &&
        nextDepts.includes("PPIC & Logistics");
      if (hasAllOld) {
        nextDepts = normalizeList([...nextDepts, ...canonicalIndirect]);
      }
    } else if (user.username === "dept_approver") {
      nextDepts = normalizeList([...nextDepts, "Maintenance", "HR GA"]);
    }

    const changed =
      nextDepts.length !== user.departments.length ||
      nextDepts.some((d, i) => d !== user.departments[i]);

    if (changed) {
      await prisma.user.update({
        where: { id: user.id },
        data: { departments: nextDepts },
      });
      updatedUsers++;
    }
  }

  // 3. Sync PurchaseRequest.department
  const prs = await prisma.purchaseRequest.findMany({
    select: { id: true, department: true },
  });

  let updatedPrs = 0;
  for (const pr of prs) {
    const nextDept = normalizeDept(pr.department);
    if (nextDept !== pr.department) {
      await prisma.purchaseRequest.update({
        where: { id: pr.id },
        data: { department: nextDept },
      });
      updatedPrs++;
    }
  }

  // Summary
  const finalItems = await prisma.item.findMany({
    where: { isActive: true, NOT: { departments: { isEmpty: true } } },
    select: { departments: true },
  });
  const itemDeptCounts: Record<string, number> = {};
  for (const it of finalItems) {
    for (const d of it.departments) itemDeptCounts[d] = (itemDeptCounts[d] || 0) + 1;
  }

  const finalUsers = await prisma.user.findMany({
    where: { NOT: { departments: { isEmpty: true } } },
    select: { username: true, departments: true },
    orderBy: { username: "asc" },
  });

  console.log(
    JSON.stringify(
      {
        updatedItems,
        updatedUsers,
        updatedPrs,
        itemDeptCounts,
        finalUsers,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error("Sync error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
