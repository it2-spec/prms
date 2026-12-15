"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  clearMfaChallenge,
  createMfaChallenge,
  createSession,
  getMfaChallenge,
} from "@/lib/auth";
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  decryptMfaSecret,
  encryptMfaSecret,
  generateQrDataUrl,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/mfa";
import { writeAuditLog } from "@/lib/utils";

function roleHome(role: string) {
  if (role === "PURCHASING") return "/purchasing";
  if (role === "WAREHOUSE") return "/warehouse";
  if (role === "DEPT_APPROVER") return "/department";
  if (role === "ADMIN_PRODUKSI" || role === "ADMIN_INDIRECT") return "/department";
  return "/supplier";
}

export async function loginAction(formData: FormData) {
  try {
    const username = String(formData.get("username") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    const user = await prisma.user.findUnique({
      where: { username },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      return { error: "Invalid username or password." };
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return { error: "Invalid username or password." };
    }

    if (user.mfaEnabled && user.mfaSecret) {
      await createMfaChallenge({
        userId: user.id,
        purpose: "verify",
        role: user.role.name,
      });
      return {
        mfaStep: "verify" as const,
        username: user.username,
      };
    }

    if (user.mfaRequired && !user.mfaEnabled) {
      const manualSecret = generateTotpSecret();
      const pendingSecretEnc = encryptMfaSecret(manualSecret);
      const otpAuthUri = buildOtpAuthUri(user.username, manualSecret);
      const qrDataUrl = await generateQrDataUrl(otpAuthUri);

      await createMfaChallenge({
        userId: user.id,
        purpose: "setup",
        pendingSecretEnc,
        role: user.role.name,
      });

      return {
        mfaStep: "setup" as const,
        username: user.username,
        qrDataUrl,
        manualSecret,
      };
    }

    await clearMfaChallenge();
    await createSession({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role.name,
      approvalLevel: user.approvalLevel,
      supplierId: user.supplierId,
      warehouseId: user.warehouseId,
    });

    await writeAuditLog(
      { id: user.id, username: user.username, name: user.name, role: user.role.name },
      "LOGIN",
      "User",
      user.id,
    );

    return { success: true, redirectUrl: roleHome(user.role.name) };
  } catch (e) {
    console.error("[LOGIN]", e);
    return { error: "A server error occurred." };
  }
}

export async function verifyMfaLoginAction(formData: FormData) {
  try {
    const challenge = await getMfaChallenge();
    if (!challenge || challenge.purpose !== "verify") {
      return {
        error: "Your verification session has expired. Please sign in again.",
        expired: true,
      };
    }

    const rawCode = String(formData.get("code") ?? "").trim();
    const useRecovery = String(formData.get("useRecovery") ?? "") === "true";

    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      include: { role: true },
    });

    if (!user || !user.isActive || !user.mfaEnabled || !user.mfaSecret) {
      await clearMfaChallenge();
      return {
        error: "Two-factor authentication is no longer active for this account.",
        expired: true,
      };
    }

    const normalized = rawCode.replace(/[\s-]+/g, "");
    let usedRecovery = false;

    if (useRecovery || normalized.length > 6) {
      const { matched, remainingHashes } = consumeRecoveryCode(
        rawCode,
        user.mfaRecoveryCodes ?? []
      );
      if (!matched) {
        return { error: "Invalid recovery code. Please check and try again." };
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { mfaRecoveryCodes: remainingHashes },
      });
      usedRecovery = true;
    } else {
      const secret = decryptMfaSecret(user.mfaSecret);
      if (!verifyTotpCode(secret, rawCode)) {
        return { error: "Invalid verification code. Please check your authenticator app." };
      }
    }

    await clearMfaChallenge();
    await createSession({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role.name,
      approvalLevel: user.approvalLevel,
      supplierId: user.supplierId,
      warehouseId: user.warehouseId,
    });

    await writeAuditLog(
      { id: user.id, username: user.username, name: user.name, role: user.role.name },
      usedRecovery ? "LOGIN_MFA_RECOVERY" : "LOGIN_MFA",
      "User",
      user.id,
    );

    return { success: true, redirectUrl: roleHome(user.role.name) };
  } catch (e) {
    console.error("[VERIFY_MFA]", e);
    return { error: "Failed to verify two-factor authentication code." };
  }
}

export async function completeForcedMfaSetupAction(formData: FormData) {
  try {
    const challenge = await getMfaChallenge();
    if (
      !challenge ||
      challenge.purpose !== "setup" ||
      !challenge.pendingSecretEnc
    ) {
      return {
        error: "Your setup session has expired. Please sign in again.",
        expired: true,
      };
    }

    const rawCode = String(formData.get("code") ?? "").trim();
    const user = await prisma.user.findUnique({
      where: { id: challenge.userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      await clearMfaChallenge();
      return { error: "Account not found or inactive.", expired: true };
    }

    const plainSecret = decryptMfaSecret(challenge.pendingSecretEnc);
    if (!verifyTotpCode(plainSecret, rawCode)) {
      return {
        error: "Invalid 6-digit code. Make sure your device time is synced and try again.",
      };
    }

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        mfaEnabled: true,
        mfaSecret: challenge.pendingSecretEnc,
        mfaRecoveryCodes: hashedCodes,
      },
    });

    await clearMfaChallenge();
    await createSession({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role.name,
      approvalLevel: user.approvalLevel,
      supplierId: user.supplierId,
      warehouseId: user.warehouseId,
    });

    const actor = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role.name,
    };
    await writeAuditLog(actor, "MFA_ENABLED", "User", user.id, "2FA activated during required setup");
    await writeAuditLog(actor, "LOGIN_MFA", "User", user.id);

    return {
      success: true,
      recoveryCodes: plainCodes,
      redirectUrl: roleHome(user.role.name),
    };
  } catch (e) {
    console.error("[COMPLETE_FORCED_MFA_SETUP]", e);
    return { error: "Failed to complete authenticator setup." };
  }
}

export async function cancelMfaChallengeAction() {
  await clearMfaChallenge();
  return { success: true };
}
