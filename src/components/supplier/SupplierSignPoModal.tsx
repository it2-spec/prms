"use client";

import React, { useRef, useState, useEffect } from "react";
import {
  PenTool,
  CheckCircle2,
  RotateCcw,
  X,
  Loader2,
  Upload,
  Stamp,
  ImagePlus,
} from "lucide-react";
import { Button } from "@/components/ui";

interface SupplierSignPoModalProps {
  poId: string;
  poNumber: string;
  defaultSignerName: string;
  defaultStampImage?: string | null;
  triggerLabel?: string;
  triggerClassName?: string;
  onSuccess?: () => void;
}

const MAX_STAMP_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_STAMP_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

async function processStampFile(file: File): Promise<string> {
  if (!ALLOWED_STAMP_MIME.has(file.type)) {
    throw new Error("Stamp format must be PNG, JPG, or WEBP.");
  }
  if (file.size > MAX_STAMP_FILE_BYTES) {
    throw new Error("Maximum stamp file size is 5 MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read stamp file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid stamp image file."));
      img.onload = () => {
        const maxDim = 400;
        let width = img.naturalWidth || 200;
        let height = img.naturalHeight || 200;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const offscreen = document.createElement("canvas");
        offscreen.width = width;
        offscreen.height = height;
        const ctx = offscreen.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas is not supported by your browser."));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(offscreen.toDataURL("image/png"));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SupplierSignPoModal({
  poId,
  poNumber,
  defaultSignerName,
  defaultStampImage = null,
  triggerLabel = "Accept & Sign PO",
  triggerClassName,
  onSuccess,
}: SupplierSignPoModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [signerName, setSignerName] = useState(defaultSignerName);
  const [stampImage, setStampImage] = useState<string | null>(defaultStampImage || null);
  const [isDefaultStampUsed, setIsDefaultStampUsed] = useState(Boolean(defaultStampImage));
  const [saveStampAsDefault, setSaveStampAsDefault] = useState(true);
  const [processingStamp, setProcessingStamp] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);

  // Initialize canvas & reset defaults when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStampImage(defaultStampImage || null);
    setIsDefaultStampUsed(Boolean(defaultStampImage));
    setSaveStampAsDefault(true);
    setError(null);

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set high-DPI scaling
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setHasDrawn(false);
  }, [isOpen, defaultStampImage]);

  const getCanvasPos = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    } else {
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    e.preventDefault();
    isDrawingRef.current = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCanvasPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setHasDrawn(true);
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCanvasPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleStampFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setError(null);
    setProcessingStamp(true);
    try {
      const processedBase64 = await processStampFile(selected);
      setStampImage(processedBase64);
      setIsDefaultStampUsed(false);
    } catch (err: any) {
      setError(err?.message || "Failed to process stamp image.");
    } finally {
      setProcessingStamp(false);
      if (stampInputRef.current) {
        stampInputRef.current.value = "";
      }
    }
  };

  const handleSaveSignature = async () => {
    if (!signerName.trim()) {
      setError("Signer name is required.");
      return;
    }
    if (!hasDrawn) {
      setError("Please draw your signature in the signature box.");
      return;
    }
    if (!stampImage) {
      setError("Supplier company stamp is required.");
      return;
    }
    if (!agreed) {
      setError("Please check the PO acceptance agreement box.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const canvas = canvasRef.current;
      if (!canvas) throw new Error("Signature canvas not found");
      const signatureBase64 = canvas.toDataURL("image/png");

      const res = await fetch(`/api/supplier/purchase-orders/${poId}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: signerName.trim(),
          signatureImage: signatureBase64,
          stampImage,
          saveStampAsDefault,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save signature");
      }

      setIsOpen(false);
      if (onSuccess) onSuccess();
      else window.location.reload();
    } catch (err: any) {
      setError(err.message || "An error occurred while saving.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        variant="primary"
        onClick={() => setIsOpen(true)}
        className={
          triggerClassName ||
          "gap-2 font-bold shadow-md shadow-blue-500/20 cursor-pointer bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
        }
      >
        <PenTool className="w-4 h-4" />
        <span>{triggerLabel}</span>
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-card text-card-foreground rounded-2xl shadow-2xl border border-border overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-bold">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-sm sm:text-base">
                    Accept &amp; Sign Purchase Order
                  </h3>
                  <p className="text-xs text-muted-foreground font-mono">{poNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}

              {/* Signer Name Input */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  Signer Name (Supplier Representative) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="e.g., John Doe (Director / Sales Manager)"
                  className="w-full px-3.5 py-2.5 text-sm bg-background text-foreground border border-input rounded-xl focus:ring-2 focus:ring-ring outline-none transition-all"
                />
              </div>

              {/* Signature Canvas Area */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <span>Draw Digital Signature</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  {hasDrawn && (
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="text-xs text-muted-foreground hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear / Redraw</span>
                    </button>
                  )}
                </div>

                <div className="relative border-2 border-dashed border-border rounded-2xl bg-white transition-colors overflow-hidden touch-none">
                  <canvas
                    ref={canvasRef}
                    className="w-full h-40 cursor-crosshair block"
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                  />
                  {!hasDrawn && (
                    <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-slate-400 gap-1">
                      <PenTool className="w-5 h-5 opacity-40" />
                      <span className="text-xs">
                        Draw your signature here (mouse or touch)
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Your signature will automatically appear on the official Purchase Order PDF document.
                </p>
              </div>

              {/* Mandatory Company Stamp Section */}
              <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Stamp className="w-3.5 h-3.5 text-primary" />
                    <span>Supplier Company Stamp</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={stampInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleStampFileChange}
                    className="hidden"
                  />
                  {stampImage && (
                    <button
                      type="button"
                      disabled={processingStamp}
                      onClick={() => stampInputRef.current?.click()}
                      className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Change Stamp</span>
                    </button>
                  )}
                </div>

                {stampImage ? (
                  <div className="flex items-center gap-3.5">
                    <div className="bg-white rounded-xl border border-border p-2 w-20 h-20 flex items-center justify-center shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={stampImage}
                        alt="Company Stamp Preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="space-y-1 text-xs min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                          isDefaultStampUsed
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {isDefaultStampUsed ? "Saved default stamp" : "New stamp ready to use"}
                      </span>
                      <p className="text-[11px] text-muted-foreground leading-snug">
                        This stamp will be placed in the Supplier signature box on the PO PDF.
                      </p>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={processingStamp}
                    onClick={() => stampInputRef.current?.click()}
                    className="w-full rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-background/60 p-4 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer"
                  >
                    {processingStamp ? (
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-primary" />
                    )}
                    <span className="text-xs font-semibold text-foreground">
                      {processingStamp
                        ? "Processing stamp image..."
                        : "Upload Company Stamp (PNG / JPG / WEBP)"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Transparent PNG recommended. Upload once and it will be saved for future POs.
                    </span>
                  </button>
                )}

                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-muted-foreground select-none">
                  <input
                    type="checkbox"
                    checked={saveStampAsDefault}
                    onChange={(e) => setSaveStampAsDefault(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-primary focus:ring-0 border-input cursor-pointer"
                  />
                  <span>Save as default company stamp for future POs</span>
                </label>
              </div>

              {/* Agreement Checkbox */}
              <div className="pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="w-4 h-4 rounded text-primary focus:ring-0 border-input mt-0.5 cursor-pointer"
                  />
                  <span>
                    I confirm that the Supplier has{" "}
                    <strong className="text-foreground">accepted and agreed to</strong> this
                    Purchase Order, and commits to fulfilling the items according to the agreed
                    specifications and schedule.
                  </span>
                </label>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-border bg-muted/40 flex items-center justify-end gap-2.5">
              <Button
                variant="secondary"
                onClick={() => setIsOpen(false)}
                disabled={loading}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveSignature}
                disabled={loading || processingStamp}
                className="text-xs font-bold gap-1.5"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm &amp; Sign</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
