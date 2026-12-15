import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeName } from "@/lib/utils";
import fs from "fs";
import path from "path";

export const runtime = "nodejs";

const ALIAS_FILE = path.join(process.cwd(), "src", "data", "item-aliases.json");

function saveAliasesJsonBackup(aliases: Record<string, string>) {
  try {
    const dir = path.dirname(ALIAS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ALIAS_FILE, JSON.stringify(aliases, null, 2), "utf-8");
  } catch (e) {
    console.error("Error writing alias backup file:", e);
  }
}

// GET /api/import/reconcile-po/alias
export async function GET() {
  try {
    const dbAliases = await prisma.itemAlias.findMany({
      include: {
        item: { select: { id: true, code: true, name: true, paintingCode: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const aliases: Record<string, string> = {};
    for (const a of dbAliases) {
      aliases[a.alias.toUpperCase()] = a.item.name;
    }

    return NextResponse.json({ success: true, aliases, list: dbAliases });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/import/reconcile-po/alias
// body: { incomingKey?: string, incomingKeys?: string[], targetItemDescription?: string, targetItemId?: string }
//   atau { batch: Array<{ incomingKeys: string[]; targetItemId: string }> }
export async function POST(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    async function upsertAliasKeys(
      keys: string[],
      targetItem: { id: string; paintingCode: string | null },
      source: string
    ): Promise<number> {
      let count = 0;
      for (const rawKey of keys) {
        if (!rawKey || typeof rawKey !== "string") continue;
        const k = rawKey.trim();
        // Jangan simpan nomor surat jalan sebagai alias barang!
        if (k.toUpperCase().includes("/DLV/") || k.toUpperCase().includes("DLV") || k.toUpperCase().includes("/DN/")) continue;
        const normKey = normalizeName(k);
        if (!normKey) continue;

        await prisma.itemAlias.upsert({
          where: { aliasNorm: normKey },
          update: {
            itemId: targetItem.id,
            alias: k,
            source,
          },
          create: {
            itemId: targetItem.id,
            alias: k,
            aliasNorm: normKey,
            source,
          },
        });
        count++;

        // Update paintingCode jika cocok format SIxx
        if (/^SI\d+$/i.test(k) && !targetItem.paintingCode) {
          await prisma.item.update({
            where: { id: targetItem.id },
            data: { paintingCode: k.toUpperCase() },
          });
        }
      }
      return count;
    }

    // Batch mode (untuk bulk save usulan Qty Match)
    if (Array.isArray(body.batch)) {
      if (body.batch.length === 0) {
        return NextResponse.json({ error: "Daftar batch alias kosong" }, { status: 400 });
      }
      let savedCount = 0;
      for (const entry of body.batch) {
        if (!entry?.targetItemId || !Array.isArray(entry.incomingKeys) || entry.incomingKeys.length === 0) {
          continue;
        }
        const targetItem = await prisma.item.findUnique({
          where: { id: entry.targetItemId },
          select: { id: true, paintingCode: true },
        });
        if (!targetItem) continue;
        savedCount += await upsertAliasKeys(entry.incomingKeys, targetItem, "RECONCILE_QTY");
      }

      const allDbAliases = await prisma.itemAlias.findMany({
        include: { item: { select: { name: true } } },
      });
      const aliasMap: Record<string, string> = {};
      for (const a of allDbAliases) {
        aliasMap[a.alias.toUpperCase()] = a.item.name;
      }
      saveAliasesJsonBackup(aliasMap);

      return NextResponse.json({ success: true, savedCount, aliases: aliasMap });
    }

    // Single alias mode (per-row / manual mapping)
    const { incomingKey, incomingKeys, targetItemId, targetItemDescription } = body;
    if ((!incomingKey && (!incomingKeys || !incomingKeys.length)) || (!targetItemId && !targetItemDescription)) {
      return NextResponse.json(
        { error: "incomingKey/incomingKeys and targetItemId or targetItemDescription are required" },
        { status: 400 },
      );
    }

    let targetItem: { id: string; code: string; name: string; paintingCode: string | null } | null = null;

    if (targetItemId && typeof targetItemId === "string") {
      targetItem = await prisma.item.findUnique({
        where: { id: targetItemId },
        select: { id: true, code: true, name: true, paintingCode: true },
      });
    }

    if (!targetItem && targetItemDescription) {
      const cleanTarget = String(targetItemDescription).trim().replace(/\s+/g, " ");
      targetItem = await prisma.item.findFirst({
        where: {
          OR: [
            { name: { equals: cleanTarget, mode: "insensitive" } },
            { code: { equals: cleanTarget, mode: "insensitive" } },
          ],
        },
        select: { id: true, code: true, name: true, paintingCode: true },
      });

      if (!targetItem) {
        targetItem = await prisma.item.findFirst({
          where: {
            name: { contains: cleanTarget, mode: "insensitive" },
          },
          select: { id: true, code: true, name: true, paintingCode: true },
        });
      }
    }

    if (!targetItem) {
      return NextResponse.json(
        { error: `Item "${targetItemDescription || targetItemId}" tidak ditemukan di master database` },
        { status: 404 },
      );
    }

    const keys: string[] = [];
    if (incomingKey && typeof incomingKey === "string") keys.push(incomingKey);
    if (Array.isArray(incomingKeys)) keys.push(...incomingKeys);

    await upsertAliasKeys(keys, targetItem, "RECONCILE");

    // Refresh & sync ke backup JSON
    const allDbAliases = await prisma.itemAlias.findMany({
      include: { item: { select: { name: true } } },
    });
    const aliasMap: Record<string, string> = {};
    for (const a of allDbAliases) {
      aliasMap[a.alias.toUpperCase()] = a.item.name;
    }
    saveAliasesJsonBackup(aliasMap);

    return NextResponse.json({ success: true, aliases: aliasMap });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
