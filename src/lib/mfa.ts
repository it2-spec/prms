import "server-only";
import crypto from "crypto";
import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function getMfaEncryptionKey(): Buffer {
  const raw = process.env.AUTH_SECRET || "dev-secret";
  return crypto.createHash("sha256").update(raw).digest();
}

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a 160-bit (20 byte) TOTP secret encoded in RFC 4648 Base32 (no padding).
 */
export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function buildOtpAuthUri(
  username: string,
  secret: string,
  issuer = "VELTO"
): string {
  const encodedIssuer = encodeURIComponent(issuer);
  const label = `${encodedIssuer}:${encodeURIComponent(username)}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(
    secret
  )}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateQrDataUrl(otpAuthUri: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUri, {
    width: 220,
    margin: 1,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}

function computeHotp(secretKey: Buffer, counter: number): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac("sha1", secretKey).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(code % 1_000_000).padStart(6, "0");
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code using constant-time comparison.
 */
export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  window = 1
): boolean {
  const normalized = rawCode.replace(/[\s-]+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;

  const key = decodeBase32(secretBase32);
  if (key.length === 0) return false;

  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  const inputBuf = Buffer.from(normalized, "utf8");

  for (let offset = -window; offset <= window; offset++) {
    const candidate = computeHotp(key, currentCounter + offset);
    const candidateBuf = Buffer.from(candidate, "utf8");
    if (
      candidateBuf.length === inputBuf.length &&
      crypto.timingSafeEqual(candidateBuf, inputBuf)
    ) {
      return true;
    }
  }

  return false;
}

export function encryptMfaSecret(plainSecret: string): string {
  const key = getMfaEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plainSecret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

export function decryptMfaSecret(encrypted: string): string {
  const parts = encrypted.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted MFA secret format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getMfaEncryptionKey();
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(data), decipher.final()]);
  return plain.toString("utf8");
}

function hashRecoveryCode(normalizedCode: string): string {
  const key = getMfaEncryptionKey();
  return crypto
    .createHmac("sha256", key)
    .update(normalizedCode)
    .digest("hex");
}

export function generateRecoveryCodes(count = 8): {
  plainCodes: string[];
  hashedCodes: string[];
} {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = "";
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(raw));
  }

  return { plainCodes, hashedCodes };
}

export function consumeRecoveryCode(
  rawInput: string,
  hashedCodes: string[]
): { matched: boolean; remainingHashes: string[] } {
  const normalized = rawInput.toUpperCase().replace(/[\s-]+/g, "");
  if (normalized.length !== 8 || hashedCodes.length === 0) {
    return { matched: false, remainingHashes: hashedCodes };
  }

  const inputHash = Buffer.from(hashRecoveryCode(normalized), "hex");
  let matchedIndex = -1;

  for (let i = 0; i < hashedCodes.length; i++) {
    const candidate = Buffer.from(hashedCodes[i], "hex");
    if (
      candidate.length === inputHash.length &&
      crypto.timingSafeEqual(candidate, inputHash)
    ) {
      matchedIndex = i;
      break;
    }
  }

  if (matchedIndex === -1) {
    return { matched: false, remainingHashes: hashedCodes };
  }

  const remainingHashes = hashedCodes.filter((_, idx) => idx !== matchedIndex);
  return { matched: true, remainingHashes };
}
