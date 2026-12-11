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
// body: { incomingKey?: string, incomingKeys?: string[], targetItemDescription: string }
export async function POST(req: NextRequest) {
  try {
    const { user } = await getSessionUser();
    if (!user || user.role !== "PURCHASING") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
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
          source: "RECONCILE",
        },
        create: {
          itemId: targetItem.id,
          alias: k,
          aliasNorm: normKey,
          source: "RECONCILE",
        },
      });

      // Update paintingCode jika cocok format SIxx
      if (/^SI\d+$/i.test(k) && !targetItem.paintingCode) {
        await prisma.item.update({
          where: { id: targetItem.id },
          data: { paintingCode: k.toUpperCase() },
        });
      }
    }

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
