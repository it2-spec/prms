import { NextResponse } from "next/server";

/**
 * Validasi API Key untuk endpoint integrasi eksternal
 * Menerima API Key via header `x-api-key` atau `Authorization: Bearer <API_KEY>`
 */
export function validateExternalApiKey(request: Request): {
  isValid: boolean;
  unauthorizedResponse?: NextResponse;
} {
  const configuredKey =
    process.env.PRMS_EXTERNAL_API_KEY || "prms-ext-api-key-2026-secret";

  const apiKeyHeader = request.headers.get("x-api-key");
  const authHeader = request.headers.get("authorization");

  let providedKey: string | null = null;
  if (apiKeyHeader) {
    providedKey = apiKeyHeader.trim();
  } else if (authHeader) {
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      providedKey = authHeader.substring(7).trim();
    } else {
      providedKey = authHeader.trim();
    }
  }

  if (!providedKey || providedKey !== configuredKey) {
    return {
      isValid: false,
      unauthorizedResponse: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: API Key tidak valid atau tidak disertakan.",
          hint: "Sertakan header 'x-api-key: <YOUR_API_KEY>' atau 'Authorization: Bearer <YOUR_API_KEY>'",
        },
        { status: 401 }
      ),
    };
  }

  return { isValid: true };
}

