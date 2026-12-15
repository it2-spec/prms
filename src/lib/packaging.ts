export type PackagingRecommendation = {
  qty: number;
  packs: number;
  label: string;
};

export type PackagingValidationResult = {
  hasPackaging: boolean;
  isValid: boolean;
  size: number;
  packs: number;
  baseUnit: string;
  pkgUnit: string;
  recommendations: PackagingRecommendation[];
  message: string | null;
};

export function validatePackagingQty(
  qty: number,
  packageSize: number | string | null | undefined,
  packageUnit?: string | null,
  unit?: string | null
): PackagingValidationResult {
  const size = Number(packageSize ?? 0);
  const baseUnit = unit?.trim() || "unit";
  const pkgUnit = packageUnit?.trim() || "kemasan";

  if (!Number.isFinite(size) || size <= 1) {
    return {
      hasPackaging: false,
      isValid: true,
      size: 1,
      packs: qty,
      baseUnit,
      pkgUnit,
      recommendations: [],
      message: null,
    };
  }

  const safeQty = Number.isFinite(qty) ? qty : 0;
  const remainder = safeQty % size;
  const isMultiple =
    safeQty >= size &&
    (Math.abs(remainder) < 1e-6 || Math.abs(size - remainder) < 1e-6);

  if (isMultiple) {
    const packs = Math.round(safeQty / size);
    return {
      hasPackaging: true,
      isValid: true,
      size,
      packs,
      baseUnit,
      pkgUnit,
      recommendations: [],
      message: null,
    };
  }

  const lowerPacks = Math.floor(safeQty / size);
  const upperPacks = Math.max(1, Math.ceil(safeQty / size));
  const candidates: PackagingRecommendation[] = [];

  if (lowerPacks >= 1) {
    const lowerQty = Number((lowerPacks * size).toFixed(2));
    candidates.push({
      qty: lowerQty,
      packs: lowerPacks,
      label: `${lowerQty} ${baseUnit} (${lowerPacks} ${pkgUnit})`,
    });
  }

  const upperQty = Number((upperPacks * size).toFixed(2));
  if (!candidates.some((c) => c.qty === upperQty)) {
    candidates.push({
      qty: upperQty,
      packs: upperPacks,
      label: `${upperQty} ${baseUnit} (${upperPacks} ${pkgUnit})`,
    });
  }

  const message =
    safeQty < size
      ? `Qty minimal ${size} ${baseUnit} (1 ${pkgUnit}). Rekomendasi: ${upperQty} ${baseUnit} (1 ${pkgUnit}).`
      : `Qty harus kelipatan ${size} ${baseUnit} (1 ${pkgUnit}). Rekomendasi: ${candidates
          .map((c) => c.label)
          .join(" atau ")}.`;

  return {
    hasPackaging: true,
    isValid: false,
    size,
    packs: safeQty / size,
    baseUnit,
    pkgUnit,
    recommendations: candidates,
    message,
  };
}

export function stepPackagingQty(
  currentQty: number,
  packageSize: number,
  direction: "up" | "down"
): number {
  const size = Math.max(1, Number(packageSize) || 1);
  const safeQty = Number.isFinite(currentQty) ? currentQty : 0;

  if (direction === "up") {
    return Number((Math.max(size, (Math.floor(safeQty / size) + 1) * size)).toFixed(2));
  }

  return Number((Math.max(size, (Math.ceil(safeQty / size) - 1) * size)).toFixed(2));
}
