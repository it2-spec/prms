import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { nextNumber, writeAuditLog, normalizeDepartment } from "@/lib/utils";
import { notifyNewPo, notifyPrPoCreated } from "@/lib/notifications";
import PoForm from "./PoForm";

export const dynamic = "force-dynamic";

async function createPo(formData: FormData): Promise<{ error?: string; redirect?: string; poId?: string }> {
  "use server";
  const { user } = await getSessionUser();
  if (!user || user.role !== "PURCHASING") return { error: "Unauthorized" };

  const supplierId = String(formData.get("supplierId") ?? "").trim();
  const warehouseId = String(formData.get("warehouseId") ?? "").trim();
  const poNumberCustom = String(formData.get("poNumber") ?? "").trim();
  const purchaseRequestId = String(formData.get("purchaseRequestId") ?? "").trim();
  const poDateRaw = String(formData.get("poDate") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();
  const purposeProject = String(formData.get("purposeProject") ?? "").trim();
  const expectedDeliveryRaw = String(formData.get("expectedDelivery") ?? "").trim();
  const deliveryDateType = String(formData.get("deliveryDateType") ?? "DATE").trim().toUpperCase();
  const notes = String(formData.get("notes") ?? "").trim();
  const detailsRaw = String(formData.get("details") ?? "[]");

  let details: {
    itemId: string;
    customItemName?: string;
    unit?: string;
    qty: number;
    unitPrice: number;
    description?: string;
    partNo?: string;
    manufacturer?: string;
    prDetailId?: string;
  }[];
  try {
    details = JSON.parse(detailsRaw);
  } catch {
    return { error: "Invalid item data" };
  }

  if (!supplierId) return { error: "Supplier is required" };
  if (!details.length) return { error: "At least one item must be added" };

  const poDate = poDateRaw ? new Date(poDateRaw) : new Date();
  let expectedDeliveryDateStr = expectedDeliveryRaw;
  if (expectedDeliveryDateStr && /^\d{4}-\d{2}$/.test(expectedDeliveryDateStr)) {
    expectedDeliveryDateStr += "-01";
  }
  const expectedDelivery = expectedDeliveryDateStr ? new Date(expectedDeliveryDateStr) : null;

  // Resolve PO Number format: apakah menggunakan pola urut standar PT SRI atau custom
  const isStandardPattern = !poNumberCustom || /^\d{4}\/SRI\/PUD\/[IVXLCDM]+\/\d{4}$/i.test(poNumberCustom);

  // Jika custom manual non-standar, pastikan belum ada di database
  if (!isStandardPattern && poNumberCustom) {
    const existing = await prisma.purchaseOrder.findUnique({ where: { poNumber: poNumberCustom } });
    if (existing) {
      return { error: `PO Number "${poNumberCustom}" is already registered in the system. Please use another number.` };
    }
  }

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) return { error: "Supplier not found" };

  // Mekanisme Auto-Retry Concurrency Protection:
  // Jika 2 user menekan tombol simpan bersamaan dengan nomor rekomendasi yang sama,
  // request kedua akan otomatis mendeteksi benturan, mengambil nomor urut berikutnya, dan menyimpannya.
  const MAX_RETRIES = 5;
  let attempt = 0;
  let po: any = null;
  let chosenPoNumber = poNumberCustom;

  while (attempt < MAX_RETRIES) {
    attempt++;

    // Tentukan nomor PO untuk percobaan ini
    if (!chosenPoNumber || attempt > 1) {
      chosenPoNumber = await nextNumber("purchaseOrder", poDate);
    } else {
      const exist = await prisma.purchaseOrder.findUnique({ where: { poNumber: chosenPoNumber } });
      if (exist) {
        if (!isStandardPattern) {
          return { error: `PO Number "${chosenPoNumber}" is already registered in the system. Please use another number.` };
        }
        chosenPoNumber = await nextNumber("purchaseOrder", poDate);
      }
    }

    try {
      po = await prisma.$transaction(async (tx) => {
      // Ambil data item dari database untuk verifikasi harga terkini
      const itemIds = details.map((d) => d.itemId).filter(Boolean);
      const dbItems = await tx.item.findMany({
        where: { id: { in: itemIds } },
      });
      const dbItemMap = new Map(dbItems.map((i) => [i.id, i]));

      const linkedPrForDept = purchaseRequestId
        ? await tx.purchaseRequest.findUnique({
            where: { id: purchaseRequestId },
            select: { department: true },
          })
        : null;

      const deptSource = [department, linkedPrForDept?.department].filter(Boolean).join(", ");
      const deptList = Array.from(
        new Set(
          deptSource
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      const upperDeptSource = deptSource.toUpperCase();
      const inferredScope =
        upperDeptSource.includes("MOLDING") ||
        upperDeptSource.includes("MOULDING") ||
        upperDeptSource.includes("PLATING") ||
        upperDeptSource.includes("PAINTING")
          ? "PRODUCTION"
          : upperDeptSource.includes("PP") ||
              upperDeptSource.includes("QC") ||
              upperDeptSource.includes("QA") ||
              upperDeptSource.includes("ASSEMBLY") ||
              upperDeptSource.includes("PPIC") ||
              upperDeptSource.includes("MAINTENANCE") ||
              upperDeptSource.includes("HR") ||
              upperDeptSource.includes("GA")
            ? "INDIRECT"
            : "GENERAL";

      const poDetailsData: {
        itemId: string;
        qty: number;
        unit?: string;
        packageUnit?: string | null;
        packageQty?: number | null;
        unitPrice: number;
        notes?: string | null;
        purchaseRequestDetailId?: string | null;
      }[] = [];

      for (const d of details) {
        let item = d.itemId ? dbItemMap.get(d.itemId) : undefined;
        const unitPrice = Math.max(0, Number(d.unitPrice) || 0);
        const qty = Math.max(1, Number(d.qty) || 1);

        // Jika item baru / ad-hoc dari PR (belum ada di Master Item), daftarkan otomatis ke Master Item
        if (!item) {
          let customName = (d.customItemName || "").trim();
          let prDetailFallback: {
            customItemName: string | null;
            unit: string | null;
            specifications: string | null;
          } | null = null;

          if (!customName && d.prDetailId) {
            prDetailFallback = await tx.purchaseRequestDetail.findUnique({
              where: { id: d.prDetailId },
              select: { customItemName: true, unit: true, specifications: true },
            });
            customName = (prDetailFallback?.customItemName || "").trim();
          }

          if (customName) {
            const preferredCode = (d.partNo || "").trim();
            let matchedItem = preferredCode
              ? await tx.item.findFirst({
                  where: { code: { equals: preferredCode, mode: "insensitive" } },
                })
              : null;

            if (!matchedItem) {
              matchedItem = await tx.item.findFirst({
                where: { name: { equals: customName, mode: "insensitive" } },
              });
            }

            if (!matchedItem) {
              const codePrefix = d.prDetailId ? "REQ" : "ITM";
              const fallbackCode = `${codePrefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
                .toString(36)
                .slice(2, 5)
                .toUpperCase()}`;
              matchedItem = await tx.item.create({
                data: {
                  code: preferredCode || fallbackCode,
                  name: customName,
                  unit: d.unit?.trim() || prDetailFallback?.unit?.trim() || "Pcs",
                  lastUnitPrice: unitPrice > 0 ? unitPrice : null,
                  description:
                    d.description?.trim() ||
                    prDetailFallback?.specifications?.trim() ||
                    (d.manufacturer?.trim() ? `Manufacturer: ${d.manufacturer.trim()}` : null),
                  departmentScope: inferredScope,
                  departments: deptList,
                  isActive: true,
                },
              });
            }
            item = matchedItem;
            dbItemMap.set(item.id, item);

            if (d.prDetailId) {
              await tx.purchaseRequestDetail.update({
                where: { id: d.prDetailId },
                data: { itemId: item.id },
              });
            }
          }
        }

        if (!item) continue;

        // Deteksi apakah harga diubah dari harga master
        const oldPrice = item.lastUnitPrice ? Number(item.lastUnitPrice) : null;
        const isPriceChanged = unitPrice > 0 && (oldPrice === null || Math.abs(oldPrice - unitPrice) > 0.01);

        if (isPriceChanged) {
          // 1. Catat riwayat perubahan harga
          await tx.itemPriceHistory.create({
            data: {
              itemId: item.id,
              oldUnitPrice: oldPrice,
              newUnitPrice: unitPrice,
              source: `PO #${chosenPoNumber}`,
            },
          });

          // 2. Update harga terbaru di tabel master item
          await tx.item.update({
            where: { id: item.id },
            data: { lastUnitPrice: unitPrice },
          });
        }

        const pkgSize = item.packageSize ? Number(item.packageSize) : null;
        const packageQty = pkgSize && pkgSize > 0 ? Math.ceil(qty / pkgSize) : null;

        const notesDetail = [
          (d as any).description?.trim() ? `Spec: ${(d as any).description.trim()}` : null,
          (d as any).partNo ? `Part No: ${(d as any).partNo}` : null,
          (d as any).manufacturer ? `Manufacturer: ${(d as any).manufacturer}` : null,
        ].filter(Boolean).join(" | ");

        poDetailsData.push({
          itemId: item.id,
          qty,
          unit: (d as any).unit || item.unit || "kg",
          packageUnit: item.packageUnit || null,
          packageQty,
          unitPrice,
          notes: notesDetail || null,
          purchaseRequestDetailId: d.prDetailId || null,
        });
      }

      if (poDetailsData.length === 0) {
        throw new Error("No valid items to save");
      }

      const createdPo = await tx.purchaseOrder.create({
        data: {
          poNumber: chosenPoNumber,
          purchaseRequestId: purchaseRequestId || null,
          supplierId,
          warehouseId: warehouseId || null,
          createdById: user.id,
          poDate: isNaN(poDate.getTime()) ? new Date() : poDate,
          expectedDelivery: expectedDelivery && !isNaN(expectedDelivery.getTime()) ? expectedDelivery : null,
          deliveryDateType: deliveryDateType === "MONTH" ? "MONTH" : "DATE",
          department: department ? normalizeDepartment(department) : null,
          purposeProject: purposeProject || null,
          notes: notes || null,
          status: "DRAFT",
          details: {
            create: poDetailsData,
          },
        },
      });

      for (const d of poDetailsData) {
        await tx.supplierItemQuality.upsert({
          where: { supplierId_itemId: { supplierId, itemId: d.itemId } },
          update: { unitPrice: d.unitPrice },
          create: { supplierId, itemId: d.itemId, unitPrice: d.unitPrice },
        });
      }

      // Jika PO dibuat dari Purchase Request, update status PR dan item-itemnya
      if (purchaseRequestId) {
        const prDetailIds = details.map((d) => d.prDetailId).filter(Boolean) as string[];
        const orderedItemIds = details.map((d) => d.itemId).filter(Boolean);

        if (prDetailIds.length > 0) {
          await tx.purchaseRequestDetail.updateMany({
            where: {
              id: { in: prDetailIds },
              purchaseRequestId,
            },
            data: {
              status: "ORDERED",
            },
          });
        } else {
          await tx.purchaseRequestDetail.updateMany({
            where: {
              purchaseRequestId,
              itemId: { in: orderedItemIds },
            },
            data: {
              status: "ORDERED",
            },
          });
        }

        const remainingPending = await tx.purchaseRequestDetail.count({
          where: {
            purchaseRequestId,
            status: "PENDING",
          },
        });

        await tx.purchaseRequest.update({
          where: { id: purchaseRequestId },
          data: {
            status: remainingPending === 0 ? "ORDERED" : "PARTIAL_PO",
          },
        });
      }

      return createdPo;
    });

    // Jika transaksi berhasil, keluar dari loop retry
    break;
  } catch (err: any) {
    // Tangani benturan concurrency (Prisma P2002 Unique Constraint Violation pada poNumber)
    const isUniqueCollision = err?.code === "P2002" && (
      (Array.isArray(err?.meta?.target) && err.meta.target.includes("poNumber")) ||
      (typeof err?.message === "string" && err.message.includes("poNumber"))
    );

    if (isUniqueCollision && isStandardPattern && attempt < MAX_RETRIES) {
      console.warn(`[Concurrency] Benturan nomor PO (${chosenPoNumber}) terdeteksi pada percobaan ${attempt}. Menunggu dan mengambil nomor urut baru...`);
      // Jitter acak 50 - 150ms agar request kedua tidak bentrok berulang
      await new Promise((resolve) => setTimeout(resolve, Math.floor(Math.random() * 100) + 50));
      continue;
    }

    console.error("Error creating PO:", err);
    return { error: err.message || "Failed to save Purchase Order" };
  }
}

  if (!po) {
    return { error: "Failed to create Purchase Order due to repeated sequence number collisions. Please try saving again." };
  }

  try {
    await writeAuditLog(user, "CREATE_PO", "PurchaseOrder", po.id, `Created PO ${po.poNumber}`);

    await notifyNewPo({
      poId: po.id,
      poNumber: po.poNumber,
      supplierName: supplier?.name,
      creatorName: user.name,
    });

    if (purchaseRequestId) {
      const pr = await prisma.purchaseRequest.findUnique({
        where: { id: purchaseRequestId },
        select: { id: true, prNumber: true, requestedById: true, department: true, status: true },
      });
      if (pr) {
        notifyPrPoCreated({
          prId: pr.id,
          prNumber: pr.prNumber,
          poNumber: po.poNumber,
          isPartial: pr.status === "PARTIAL_PO",
          requesterId: pr.requestedById,
          department: pr.department,
        }).catch((err) => console.error("Error notifyPrPoCreated:", err));
      }
    }

    revalidatePath("/purchasing");
    revalidatePath("/purchasing/purchase-orders");
    revalidatePath("/purchasing/items");
    return { redirect: `/purchasing/purchase-orders/${po.id}/print`, poId: po.id };
  } catch (postErr: any) {
    console.error("Error in post-PO creation hooks:", postErr);
    // PO sudah berhasil dibuat, tetap redirect
    return { redirect: `/purchasing/purchase-orders/${po.id}/print`, poId: po.id };
  }
}

export default async function NewPurchaseOrderPage(props: {
  searchParams?: Promise<{ prId?: string; detailIds?: string }>;
}) {
  const { user } = await getSessionUser();
  if (!user || user.role !== "PURCHASING") redirect("/login");

  // Manager L1 & Presdir L2 tidak diizinkan membuat PO baru (hanya approve/batal)
  if (user.approvalLevel === 1 || user.approvalLevel === 2) {
    redirect("/purchasing/purchase-orders");
  }

  const searchParams = props.searchParams ? await props.searchParams : {};
  const prId = searchParams.prId;
  const detailIds = searchParams.detailIds ? searchParams.detailIds.split(",").filter(Boolean) : null;

  const linkedPR = prId
    ? await prisma.purchaseRequest.findUnique({
        where: { id: prId },
        include: {
          details: {
            include: { item: true },
          },
        },
      })
    : null;

  // Filter PR details jika spesifik detailIds diminta
  let targetPrDetails = linkedPR?.details.filter((d) => d.status === "PENDING") || [];
  if (detailIds && detailIds.length > 0) {
    targetPrDetails = targetPrDetails.filter((d) => detailIds.includes(d.id));
  }

  const [items, suppliers, warehouses, suggestedPoNumber, depts, supplierItemQualityRows, poSupplierItems] = await Promise.all([
    prisma.item.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        packageUnit: true,
        packageSize: true,
        lastUnitPrice: true,
        description: true,
      },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        phone: true,
        contactPerson: true,
      },
    }),
    prisma.warehouse.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
      },
    }),
    nextNumber("purchaseOrder"),
    (async () => {
      try {
        if ((prisma as any).dept?.findMany) {
          return await (prisma as any).dept.findMany({
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: { id: true, code: true, name: true },
          });
        }
        return await prisma.$queryRaw<{ id: string; code: string; name: string }[]>`
          SELECT id, code, name FROM "Dept" WHERE "isActive" = true ORDER BY name ASC
        `;
      } catch (err) {
        console.error("Failed to load depts:", err);
        return [];
      }
    })(),
    prisma.supplierItemQuality.findMany({
      select: { supplierId: true, itemId: true },
    }),
    prisma.$queryRaw<{ supplierId: string; itemId: string }[]>`
      SELECT DISTINCT po."supplierId", pod."itemId"
      FROM "PurchaseOrderDetail" pod
      INNER JOIN "PurchaseOrder" po ON po.id = pod."purchaseOrderId"
      WHERE po.status <> 'CANCELLED'
    `,
  ]);

  const activeItemIds = new Set(items.map((i) => i.id));
  const supplierItemSets = new Map<string, Set<string>>();
  for (const row of [...supplierItemQualityRows, ...poSupplierItems]) {
    if (!activeItemIds.has(row.itemId)) continue;
    let set = supplierItemSets.get(row.supplierId);
    if (!set) {
      set = new Set();
      supplierItemSets.set(row.supplierId, set);
    }
    set.add(row.itemId);
  }
  const supplierItemMap: Record<string, string[]> = {};
  for (const [sid, idSet] of supplierItemSets.entries()) {
    supplierItemMap[sid] = Array.from(idSet);
  }

  return (
    <div className="w-full space-y-6 pb-12">
      <PoForm
        suggestedPoNumber={suggestedPoNumber}
        departments={depts}
        supplierItemMap={supplierItemMap}
        initialPurchaseRequestId={linkedPR?.id}
        initialPrNumber={linkedPR?.prNumber}
        initialDepartment={linkedPR?.department}
        initialPurposeProject={linkedPR?.purposeNotes ?? undefined}
        initialRows={
          targetPrDetails.length > 0
            ? targetPrDetails
                .filter((d) => d.itemId || d.customItemName)
                .map((d) => ({
                  prDetailId: d.id,
                  itemId: d.itemId || `NEW_PR_ITEM:${d.id}`,
                  customItemName: !d.itemId && d.customItemName ? d.customItemName.trim() : undefined,
                  prItemLabel: d.item
                    ? `${d.item.code} - ${d.item.name}${d.item.unit ? ` (${d.item.unit})` : ""}`
                    : undefined,
                  description: d.specifications || d.item?.description || "",
                  unit: d.unit || d.item?.unit || "",
                  qty: d.qty,
                  packageQty: "",
                  unitPrice: Number(d.estimatedPrice || d.item?.lastUnitPrice || 0),
                }))
            : undefined
        }
        items={items.map((i) => ({
          id: i.id,
          code: i.code,
          name: i.name,
          unit: i.unit,
          packageUnit: i.packageUnit,
          packageSize: i.packageSize ? Number(i.packageSize) : null,
          lastUnitPrice: i.lastUnitPrice ? Number(i.lastUnitPrice) : 0,
          description: i.description ?? null,
        }))}
        suppliers={suppliers.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          address: s.address,
          phone: s.phone,
          contactPerson: s.contactPerson,
        }))}
        warehouses={warehouses.map((w) => ({
          id: w.id,
          code: w.code,
          name: w.name,
        }))}
        createPo={createPo}
      />
    </div>
  );
}

