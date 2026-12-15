"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Package,
  Save,
  RefreshCw,
  Trash2,
  Info,
} from "lucide-react";
import { Card, PageTitle, Badge, Button } from "@/components/ui";

type ParsedItem = {
  name: string;
  packageUnit: string | null;
  packageSize: number | null;
  unit: string | null;
  lastUnitPrice: number | null;
};

type ImportMode = "upsert" | "skip_existing" | "overwrite";

const formatRp = (val: number | null) =>
  val == null ? "—" : "Rp " + val.toLocaleString("id-ID");

export default function ImportItemsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ImportMode>("upsert");

  const [parsedItems, setParsedItems] = useState<ParsedItem[] | null>(null);
  const [search, setSearch] = useState("");

  const [commitResult, setCommitResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    message: string;
  } | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFile(selected);
    setLoading(true);
    setError(null);
    setParsedItems(null);
    setCommitResult(null);

    try {
      const fd = new FormData();
      fd.append("file", selected);

      const res = await fetch("/api/master/items/parse-excel", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Failed to read Excel file");
        return;
      }

      setParsedItems(data.items);
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommit() {
    if (!parsedItems || parsedItems.length === 0) return;

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/master/items/commit-excel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: parsedItems, mode }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || "Failed to save items");
        return;
      }

      setCommitResult(data);
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setFile(null);
    setParsedItems(null);
    setCommitResult(null);
    setError(null);
    setSearch("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const filteredItems = (parsedItems ?? []).filter(
    (i) =>
      !search ||
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      (i.packageUnit ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <PageTitle
        title="Import Master Items from Excel"
        subtitle="Upload an Excel file to bulk-import item data"
        breadcrumb={["Master Data", "Items", "Import Excel"]}
        action={
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => router.push("/purchasing/items")}
          >
            <ArrowLeft className="w-4 h-4" /> Back to Master Items
          </Button>
        }
      />

      {/* ── Step 1: Upload File ───────────────────────────────────────────── */}
      <Card className="p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">1</div>
          <div>
            <p className="font-semibold text-slate-800 text-sm">Upload Excel File</p>
            <p className="text-xs text-slate-500">Column format: DESCRIPTIONS | package unit | package size | unit | harga /kg</p>
          </div>
        </div>

        {/* Format Info */}
        <div className="mb-4 p-3 rounded-lg bg-blue-50 border border-blue-100 flex gap-3">
          <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-blue-700">
            <p className="font-semibold mb-1">Supported Excel Format:</p>
            <table className="text-xs">
              <thead>
                <tr className="text-blue-500">
                  <th className="text-left pr-4 font-semibold">DESCRIPTIONS</th>
                  <th className="text-left pr-4 font-semibold">package unit</th>
                  <th className="text-left pr-4 font-semibold">package size</th>
                  <th className="text-left pr-4 font-semibold">unit</th>
                  <th className="text-left font-semibold">harga /kg</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="pr-4">ECONET Thinner #P135...</td>
                  <td className="pr-4">pail</td>
                  <td className="pr-4">15</td>
                  <td className="pr-4">lt</td>
                  <td>123.996</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {!parsedItems && !loading && !commitResult && (
          <label
            htmlFor="file-import-items"
            className="flex flex-col items-center justify-center gap-3 border-2 border-dashed border-slate-200 rounded-xl py-10 cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all"
          >
            <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
              <FileSpreadsheet className="w-7 h-7 text-slate-400" />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-slate-700">Click to select an Excel file</p>
              <p className="text-xs text-slate-400 mt-1">Format: .xlsx or .xls</p>
            </div>
            <input
              ref={fileInputRef}
              id="file-import-items"
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleFileSelect}
            />
          </label>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-3 py-10">
            <RefreshCw className="w-5 h-5 text-primary animate-spin" />
            <span className="text-sm text-slate-600">Reading Excel file...</span>
          </div>
        )}

        {file && parsedItems && (
          <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-100 rounded-lg">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-emerald-800 truncate">{file.name}</p>
              <p className="text-xs text-emerald-600">{parsedItems.length} items parsed from file</p>
            </div>
            <button onClick={handleReset} className="p-1.5 hover:bg-emerald-100 rounded-lg" title="Change file">
              <Trash2 className="w-4 h-4 text-emerald-500" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-3 p-3 bg-rose-50 border border-rose-200 rounded-lg">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}
      </Card>

      {/* ── Step 2: Preview + Import Mode ────────────────────────────────── */}
      {parsedItems && !commitResult && (
        <>
          <Card className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">2</div>
              <div className="flex-1">
                <p className="font-semibold text-slate-800 text-sm">Import Settings</p>
                <p className="text-xs text-slate-500">Choose what happens when an item already exists</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  {
                    key: "upsert" as ImportMode,
                    label: "Update & Add",
                    desc: "Create new items and update existing ones (name, packaging, price)",
                    color: "blue",
                  },
                  {
                    key: "skip_existing" as ImportMode,
                    label: "Add New Only",
                    desc: "Only create new items; skip items that already exist",
                    color: "emerald",
                  },
                  {
                    key: "overwrite" as ImportMode,
                    label: "Overwrite All",
                    desc: "Update all data, including overwriting existing prices",
                    color: "amber",
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setMode(opt.key)}
                  className={`text-left p-3 rounded-xl border-2 transition-all ${
                    mode === opt.key
                      ? "border-primary bg-primary/5"
                      : "border-slate-100 hover:border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`w-3 h-3 rounded-full border-2 flex-shrink-0 ${
                      mode === opt.key ? "bg-primary border-primary" : "border-slate-300"
                    }`} />
                    <p className="text-xs font-semibold text-slate-800">{opt.label}</p>
                  </div>
                  <p className="text-[11px] text-slate-500 pl-5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">3</div>
              <div className="flex-1">
                <p className="font-semibold text-slate-800 text-sm">Data Preview ({parsedItems.length} items)</p>
                <p className="text-xs text-slate-500">Review data before saving</p>
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search items..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-3 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg w-48 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-100 mb-4">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="px-3 py-2.5 text-center">Package Unit</th>
                    <th className="px-3 py-2.5 text-center">Package Size</th>
                    <th className="px-3 py-2.5 text-center">Unit</th>
                    <th className="px-3 py-2.5 text-right">Price / Unit</th>
                    <th className="px-3 py-2.5 text-right">Price / Package</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-slate-400 text-xs">
                        No items found
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item, idx) => {
                      const hargaKemasan =
                        item.lastUnitPrice != null && item.packageSize != null
                          ? item.lastUnitPrice * item.packageSize
                          : null;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="px-3 py-2 text-xs text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2 font-medium text-slate-800 max-w-xs">
                            <div className="truncate" title={item.name}>{item.name}</div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            {item.packageUnit ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold capitalize">
                                {item.packageUnit}
                              </span>
                            ) : <span className="text-slate-300 text-xs">—</span>}
                          </td>
                          <td className="px-3 py-2 text-center font-mono text-xs text-slate-700">
                            {item.packageSize ?? <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {item.unit ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">
                                {item.unit}
                              </span>
                            ) : <span className="text-slate-300 text-xs">—</span>}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-xs text-slate-800 whitespace-nowrap">
                            {formatRp(item.lastUnitPrice)}
                            {item.unit && item.lastUnitPrice != null && (
                              <span className="text-slate-400 ml-0.5">/{item.unit}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-xs whitespace-nowrap">
                            {hargaKemasan != null ? (
                              <span className="text-slate-700">
                                {formatRp(hargaKemasan)}
                                <span className="text-slate-400 ml-0.5">/{item.packageUnit || "pkg"}</span>
                              </span>
                            ) : <span className="text-slate-300">—</span>}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Total: <strong>{parsedItems.length}</strong> items to process
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={handleReset} disabled={saving}>
                  <RefreshCw className="w-4 h-4 mr-1" /> Change File
                </Button>
                <Button
                  variant="primary"
                  onClick={handleCommit}
                  disabled={saving}
                  className="gap-2"
                >
                  {saving ? (
                    <><RefreshCw className="w-4 h-4 animate-spin" /> Saving...</>
                  ) : (
                    <><Save className="w-4 h-4" /> Save {parsedItems.length} Items</>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </>
      )}

      {/* ── Result ───────────────────────────────────────────────────────── */}
      {commitResult && (
        <Card className="p-6">
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Import Successful!</h3>
              <p className="text-sm text-slate-500 mt-1">{commitResult.message}</p>
            </div>
            <div className="flex gap-4">
              <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-100 text-center min-w-[80px]">
                <p className="text-2xl font-bold text-emerald-700">{commitResult.created}</p>
                <p className="text-xs text-emerald-600 mt-0.5">Created</p>
              </div>
              <div className="px-4 py-3 rounded-xl bg-blue-50 border border-blue-100 text-center min-w-[80px]">
                <p className="text-2xl font-bold text-blue-700">{commitResult.updated}</p>
                <p className="text-xs text-blue-600 mt-0.5">Updated</p>
              </div>
              <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-100 text-center min-w-[80px]">
                <p className="text-2xl font-bold text-slate-500">{commitResult.skipped}</p>
                <p className="text-xs text-slate-400 mt-0.5">Skipped</p>
              </div>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="secondary" onClick={handleReset}>
                <Upload className="w-4 h-4 mr-1" /> Import Another File
              </Button>
              <Button variant="primary" onClick={() => router.push("/purchasing/items")}>
                <Package className="w-4 h-4 mr-1" /> View Master Items
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
