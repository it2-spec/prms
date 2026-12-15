import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export const MAX_QUOTATION_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_QUOTATION_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "quotations");

export function resolveQuotationMimeType(file: File): string | null {
  const rawType = (file.type || "").toLowerCase().trim();
  if (ALLOWED_QUOTATION_MIME_TYPES.has(rawType)) {
    return rawType;
  }
  const ext = path.extname(file.name || "").toLowerCase();
  return EXT_TO_MIME[ext] ?? null;
}

export async function saveQuotationFile(
  poId: string,
  file: File
): Promise<{
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
}> {
  const mimeType = resolveQuotationMimeType(file);
  if (!mimeType) {
    throw new Error("Format file tidak didukung. Gunakan PDF, JPG, PNG, atau WEBP.");
  }

  if (file.size <= 0) {
    throw new Error("File lampiran kosong.");
  }

  if (file.size > MAX_QUOTATION_FILE_SIZE) {
    throw new Error("Ukuran file maksimal 10 MB.");
  }

  const safePoId = poId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safePoId) {
    throw new Error("ID Purchase Order tidak valid.");
  }

  const originalName = path.basename(file.name || "quotation").replace(/[\r\n]/g, "");
  const ext = path.extname(originalName).toLowerCase() || (mimeType === "application/pdf" ? ".pdf" : ".png");
  const baseName = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "quotation";

  const uniqueName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${baseName}${ext}`;
  const poDir = path.join(STORAGE_ROOT, safePoId);
  await fs.mkdir(poDir, { recursive: true });

  const fullPath = path.resolve(poDir, uniqueName);
  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error("Path penyimpanan tidak valid.");
  }

  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(fullPath, Buffer.from(arrayBuffer));

  return {
    fileName: originalName,
    filePath: `${safePoId}/${uniqueName}`,
    mimeType,
    fileSize: file.size,
  };
}

export async function readQuotationFile(relativePath: string): Promise<Buffer> {
  const fullPath = path.resolve(STORAGE_ROOT, relativePath);
  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error("Akses path file ditolak.");
  }
  return fs.readFile(fullPath);
}

export async function deleteQuotationFile(relativePath: string): Promise<void> {
  const fullPath = path.resolve(STORAGE_ROOT, relativePath);
  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    return;
  }
  try {
    await fs.unlink(fullPath);
  } catch (err: any) {
    if (err?.code !== "ENOENT") {
      console.error("Failed to delete quotation file:", err);
    }
  }
}
