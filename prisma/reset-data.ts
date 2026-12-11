import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import * as dotenv from "dotenv";

dotenv.config();

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL tidak ditemukan di environment (.env)");
  process.exit(1);
}

const isSupabase =
  connectionString.includes("supabase.co") ||
  connectionString.includes("pooler.supabase.com");

const sanitizedConnectionString = connectionString.replace(/[?&]sslmode=[^&]+/g, "");

const pool = new Pool({
  connectionString: sanitizedConnectionString,
  ssl: isSupabase ? { rejectUnauthorized: false } : undefined,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Memulai reset bersih data transaksi & master bisnis (User, Role, Warehouse, Dept tetap aman)...");

  // 1. Lepas relasi supplierId pada akun User agar akun supplier tetap tersimpan
  const unlinked = await prisma.$executeRawUnsafe(`
    UPDATE "User" SET "supplierId" = NULL WHERE "supplierId" IS NOT NULL;
  `);
  console.log(`Unlink supplierId pada ${unlinked} akun user.`);

  // 2. Kosongkan seluruh tabel transaksi & master item/supplier
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "ReceivingDetail",
      "Receiving",
      "DeliveryDetail",
      "Delivery",
      "PurchaseOrderDetail",
      "PurchaseOrder",
      "PurchaseRequestDetail",
      "PurchaseRequest",
      "StockOutgoingDetail",
      "StockOutgoing",
      "ItemInitialStock",
      "ItemPriceHistory",
      "ItemAlias",
      "SupplierItemQuality",
      "Item",
      "Supplier"
    CASCADE;
  `);

  // 3. Bersihkan notifikasi & audit log terkait
  await prisma.$executeRawUnsafe(`DELETE FROM "Notification";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "AuditLog";`);

  console.log("SELESAI! Data PO, PR, Delivery, Receiving, Stock, Item, ItemAlias, PriceHistory, dan Supplier telah dikosongkan.");
  console.log("Tabel Role, User, Warehouse, dan Dept tetap dipertahankan.");
}

main()
  .catch((e) => {
    console.error("Gagal mereset data:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
