"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, Lock, Printer } from "lucide-react";
import { jsPDF } from "jspdf";
import type { RumahAdmin } from "@/types/peta";

interface PrintNumberPlatesShellProps {
  rumahList: RumahAdmin[];
}

type SheetPreset = "A3+" | "A3" | "A4" | "custom";
type DataSourceMode = "database" | "manual";

const SHEET_PRESETS: Record<
  Exclude<SheetPreset, "custom">,
  { label: string; widthCm: number; heightCm: number }
> = {
  "A3+": { label: "A3+ (47 × 31 cm)", widthCm: 47, heightCm: 31 },
  A3: { label: "A3 Landscape (42 × 29.7 cm)", widthCm: 42, heightCm: 29.7 },
  A4: { label: "A4 Portrait (21 × 29.7 cm)", widthCm: 21, heightCm: 29.7 },
};

// Konstanta persis dari generator_plat_rumah.html (20 x 9 cm @ 300 dpi)
const W = 2362;
const H = 1063;
const K = W / 756;
const ASPECT_RATIO = 20 / 9;

// Posisi diukur dari SVG Canva (koordinat 756 x 340):
// tengah x, garis dasar y, tinggi huruf, lebar contoh, lebar maksimum, font family
const L: Record<
  "nama" | "nomor" | "rt" | "rw",
  [number, number, number, string, number, number, "Plat" | "Angka"]
> = {
  nama: [455.7, 71, 45, "TUKIRAN", 264.5, 490, "Plat"],
  nomor: [311.4, 220.3, 92.5, "001", 201, 250, "Angka"],
  rt: [605, 152.5, 43, "RT 001", 177.7, 260, "Plat"],
  rw: [604, 221, 43, "RW  003", 212.3, 260, "Plat"],
};

function teks(
  c: CanvasRenderingContext2D,
  key: keyof typeof L,
  t: string
) {
  const [x, y, h, contoh, lebar, maks, fam] = L[key];
  const wt = fam === "Angka" ? "700 " : "";
  c.font = `${wt}100px ${fam}`;
  const size =
    (100 * h) / c.measureText(fam === "Angka" ? "0" : "H").actualBoundingBoxAscent;
  c.font = `${wt}${size}px ${fam}`;
  const sx = lebar / c.measureText(contoh).width;
  const w = c.measureText(t).width * sx;
  const fit = Math.min(1, maks / w);

  c.save();
  c.translate(x, y);
  c.scale(sx * fit, fit);
  c.textAlign = "center";
  c.lineJoin = "round";
  c.strokeStyle = "#d4af37";
  c.lineWidth = 3.6;
  c.strokeText(t, 0, 0);
  c.fillStyle = "#fffefb";
  c.fillText(t, 0, 0);
  c.restore();
}

function gambarPlat(
  bg: HTMLImageElement,
  row: [string, string, string, string]
): HTMLCanvasElement {
  const [no, nama, rt, rw] = row;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d");
  if (!c) return cv;
  c.scale(K, H / 340);
  c.drawImage(bg, 0, 0, 756, 340);
  const p = (v: string) => v.padStart(3, "0");
  teks(c, "nama", nama.toUpperCase());
  teks(c, "nomor", p(no));
  teks(c, "rt", `RT ${p(rt)}`);
  teks(c, "rw", `RW  ${p(rw)}`);
  return cv;
}

function PlateCanvasPreview({
  bg,
  assetsReady,
  row,
  widthPx,
  heightPx,
}: {
  bg: HTMLImageElement | null;
  assetsReady: boolean;
  row: [string, string, string, string];
  widthPx: number;
  heightPx: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [no, nama, rt, rw] = row;

  useEffect(() => {
    if (!assetsReady || !bg || !canvasRef.current) return;
    const cv = canvasRef.current;
    cv.width = W;
    cv.height = H;
    const c = cv.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, W, H);
    c.save();
    c.scale(K, H / 340);
    c.drawImage(bg, 0, 0, 756, 340);
    const p = (v: string) => v.padStart(3, "0");
    teks(c, "nama", nama.toUpperCase());
    teks(c, "nomor", p(no));
    teks(c, "rt", `RT ${p(rt)}`);
    teks(c, "rw", `RW  ${p(rw)}`);
    c.restore();
  }, [assetsReady, bg, no, nama, rt, rw]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
      className="block"
    />
  );
}

export default function PrintNumberPlatesShell({
  rumahList,
}: PrintNumberPlatesShellProps) {
  const [dataSource, setDataSource] = useState<DataSourceMode>("database");
  const [rtFilter, setRtFilter] = useState<number | "semua">("semua");
  const [selectedIdsText, setSelectedIdsText] = useState("");
  const [rwText, setRwText] = useState("003");
  const [manualText, setManualText] = useState(
    "001,Tukiran,001,003\n002,Rintem,001,003"
  );

  // Ukuran plat (cm), aspek rasio dikunci 20 : 9
  const [plateWidthCm, setPlateWidthCm] = useState(20);
  const [plateHeightCm, setPlateHeightCm] = useState(9);
  const [gapCm, setGapCm] = useState(0.3);

  // Ukuran kertas cetak (cm)
  const [sheetPreset, setSheetPreset] = useState<SheetPreset>("A3+");
  const [customSheetW, setCustomSheetW] = useState("47");
  const [customSheetH, setCustomSheetH] = useState("31");
  const [marginCm, setMarginCm] = useState(1.2);

  // Aset template & font dari generator_plat_rumah.html
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const assetsReady = bgImage !== null;
  const [assetError, setAssetError] = useState<string | null>(null);

  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAssets() {
      try {
        const bg = new Image();
        bg.src = "/template_plat.svg";

        const fontPlat = new FontFace("Plat", "url(/fonts/plat.woff2)");
        const fontAngka = new FontFace("Angka", "url(/fonts/angka.woff2)", {
          weight: "700",
        });

        const [, loadedPlat, loadedAngka] = await Promise.all([
          bg.decode(),
          fontPlat.load(),
          fontAngka.load(),
        ]);

        if (cancelled) return;
        document.fonts.add(loadedPlat);
        document.fonts.add(loadedAngka);
        setBgImage(bg);
      } catch (err) {
        if (!cancelled) {
          setAssetError(
            err instanceof Error
              ? `Gagal memuat template plat: ${err.message}`
              : "Gagal memuat template_plat.svg atau font plat."
          );
        }
      }
    }
    void loadAssets();
    return () => {
      cancelled = true;
    };
  }, []);

  function handlePlateWidthChange(raw: string) {
    const val = Number.parseFloat(raw);
    if (!Number.isFinite(val) || val <= 0) {
      setPlateWidthCm(0);
      return;
    }
    const clampedW = Math.min(45, Math.max(4, val));
    setPlateWidthCm(Number(clampedW.toFixed(2)));
    setPlateHeightCm(Number((clampedW / ASPECT_RATIO).toFixed(2)));
  }

  function handlePlateHeightChange(raw: string) {
    const val = Number.parseFloat(raw);
    if (!Number.isFinite(val) || val <= 0) {
      setPlateHeightCm(0);
      return;
    }
    const clampedH = Math.min(25, Math.max(1.8, val));
    setPlateHeightCm(Number(clampedH.toFixed(2)));
    setPlateWidthCm(Number((clampedH * ASPECT_RATIO).toFixed(2)));
  }

  const sheetSize = useMemo(() => {
    if (sheetPreset !== "custom") {
      return SHEET_PRESETS[sheetPreset];
    }
    const w = Math.max(10, Math.min(120, Number.parseFloat(customSheetW) || 47));
    const h = Math.max(10, Math.min(120, Number.parseFloat(customSheetH) || 31));
    return { label: "Custom", widthCm: w, heightCm: h };
  }, [sheetPreset, customSheetW, customSheetH]);

  const { rowsToPrint, skippedLines } = useMemo(() => {
    if (dataSource === "manual") {
      const rows: Array<[string, string, string, string]> = [];
      const bad: number[] = [];
      manualText.split("\n").forEach((line, idx) => {
        if (!line.trim()) return;
        const sep = line.includes("\t")
          ? "\t"
          : line.includes(";")
          ? ";"
          : ",";
        const parts = line.split(sep).map((s) => s.trim());
        if (parts.length === 4 && parts.every(Boolean)) {
          rows.push([parts[0], parts[1], parts[2], parts[3]]);
        } else if (!/^(no|nomor)$/i.test(parts[0] ?? "")) {
          bad.push(idx + 1);
        }
      });
      return { rowsToPrint: rows, skippedLines: bad };
    }

    let list = [...rumahList].sort((a, b) => a.no_rumah - b.no_rumah);
    if (rtFilter !== "semua") {
      list = list.filter((r) => r.rt === rtFilter);
    }
    const rawTokens = selectedIdsText
      .split(/[\s,;]+/)
      .map((t) => Number.parseInt(t.replace(/^0+/, ""), 10))
      .filter((n) => Number.isInteger(n) && n > 0);
    if (rawTokens.length > 0) {
      const wanted = new Set(rawTokens);
      list = list.filter((r) => wanted.has(r.no_rumah));
    }

    const rows: Array<[string, string, string, string]> = list.map((r) => [
      String(r.no_rumah),
      r.nama,
      String(r.rt),
      rwText.trim() || "003",
    ]);
    return { rowsToPrint: rows, skippedLines: [] as number[] };
  }, [dataSource, manualText, rumahList, rtFilter, selectedIdsText, rwText]);

  const layoutGrid = useMemo(() => {
    const safeW = Math.max(4, plateWidthCm || 20);
    const safeH = Math.max(1.8, plateHeightCm || 9);
    const availW = Math.max(safeW, sheetSize.widthCm - marginCm * 2);
    const availH = Math.max(safeH, sheetSize.heightCm - marginCm * 2);

    const cols = Math.max(1, Math.floor((availW + gapCm) / (safeW + gapCm)));
    const rows = Math.max(1, Math.floor((availH + gapCm) / (safeH + gapCm)));
    const perPage = cols * rows;

    const pages: Array<Array<[string, string, string, string]>> = [];
    for (let i = 0; i < rowsToPrint.length; i += perPage) {
      pages.push(rowsToPrint.slice(i, i + perPage));
    }

    return { cols, rows, perPage, pages, safeW, safeH };
  }, [rowsToPrint, plateWidthCm, plateHeightCm, gapCm, sheetSize, marginCm]);

  const PX_PER_CM = 20;

  async function handleDownloadPdf() {
    if (!bgImage || layoutGrid.pages.length === 0) return;
    setErrorMsg(null);
    setDownloading(true);

    try {
      const bg = bgImage;
      const widthMm = sheetSize.widthCm * 10;
      const heightMm = sheetSize.heightCm * 10;
      const plateWMm = layoutGrid.safeW * 10;
      const plateHMm = layoutGrid.safeH * 10;
      const gapMm = gapCm * 10;
      const orientation = widthMm >= heightMm ? "landscape" : "portrait";

      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: [widthMm, heightMm],
      });

      const gridW = layoutGrid.cols * plateWMm + (layoutGrid.cols - 1) * gapMm;
      const gridH = layoutGrid.rows * plateHMm + (layoutGrid.rows - 1) * gapMm;
      const startX = Math.max(0, (widthMm - gridW) / 2);
      const startY = Math.max(0, (heightMm - gridH) / 2);

      for (let pageIdx = 0; pageIdx < layoutGrid.pages.length; pageIdx++) {
        if (pageIdx > 0) {
          pdf.addPage([widthMm, heightMm], orientation);
        }
        const items = layoutGrid.pages[pageIdx];
        setProgressText(
          `Merender halaman ${pageIdx + 1} dari ${layoutGrid.pages.length}...`
        );

        for (let idx = 0; idx < items.length; idx++) {
          const col = idx % layoutGrid.cols;
          const row = Math.floor(idx / layoutGrid.cols);
          const x = startX + col * (plateWMm + gapMm);
          const y = startY + row * (plateHMm + gapMm);

          const cv = gambarPlat(bg, items[idx]);
          const dataUrl = cv.toDataURL("image/png");
          pdf.addImage(dataUrl, "PNG", x, y, plateWMm, plateHMm, undefined, "FAST");
        }
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      pdf.save(`plat-nomor-rumah-trosari1-${dateStr}.pdf`);
      setProgressText("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal membuat PDF: ${err.message}`
          : "Gagal membuat PDF. Silakan coba lagi."
      );
    } finally {
      setDownloading(false);
      setProgressText("");
    }
  }

  return (
    <div className="min-h-screen bg-slate-200 py-4 px-3 sm:px-6 print:bg-white print:p-0">
      {/* Toolbar Kontrol */}
      <div className="max-w-6xl mx-auto mb-5 rounded-xl bg-white border border-slate-300 p-4 space-y-4 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Admin
            </Link>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                Cetak Plat Penomoran Rumah
              </h1>
              <p className="text-xs text-slate-500">
                {rowsToPrint.length} plat &middot; {layoutGrid.cols} kolom &times;{" "}
                {layoutGrid.rows} baris ({layoutGrid.perPage} plat/halaman) &middot;{" "}
                {layoutGrid.pages.length} halaman
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!assetsReady || downloading || rowsToPrint.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {!assetsReady
                ? "Memuat template..."
                : downloading
                ? progressText || "Membuat PDF..."
                : "Unduh PDF"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!assetsReady || rowsToPrint.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Pengaturan Ukuran Plat (Lock 20:9), Kertas & Sumber Data */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200 text-xs">
          {/* Kolom 1: Ukuran Plat */}
          <div className="space-y-2 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">
                Ukuran Plat (Aspek Rasio 20:9)
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                <Lock className="h-3 w-3" />
                Terkunci
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-slate-600">
                Lebar (cm)
                <input
                  type="number"
                  step="0.5"
                  min={4}
                  max={45}
                  value={plateWidthCm || ""}
                  onChange={(e) => handlePlateWidthChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="block text-slate-600">
                Tinggi (cm)
                <input
                  type="number"
                  step="0.5"
                  min={1.8}
                  max={25}
                  value={plateHeightCm || ""}
                  onChange={(e) => handlePlateHeightChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                { label: "20 × 9 cm (Standar)", w: 20 },
                { label: "15 × 6.75 cm", w: 15 },
                { label: "10 × 4.5 cm", w: 10 },
              ].map((preset) => (
                <button
                  key={preset.w}
                  type="button"
                  onClick={() => handlePlateWidthChange(String(preset.w))}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kolom 2: Kertas Cetak */}
          <div className="space-y-2 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <span className="block font-semibold text-slate-800">
              Ukuran Kertas Cetak
            </span>
            <select
              value={sheetPreset}
              onChange={(e) => setSheetPreset(e.target.value as SheetPreset)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="A3+">{SHEET_PRESETS["A3+"].label}</option>
              <option value="A3">{SHEET_PRESETS.A3.label}</option>
              <option value="A4">{SHEET_PRESETS.A4.label}</option>
              <option value="custom">Custom (cm)</option>
            </select>

            {sheetPreset === "custom" ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="text-slate-600">
                  Lebar Kertas (cm)
                  <input
                    type="number"
                    step="0.5"
                    min={10}
                    max={120}
                    value={customSheetW}
                    onChange={(e) => setCustomSheetW(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </label>
                <label className="text-slate-600">
                  Tinggi Kertas (cm)
                  <input
                    type="number"
                    step="0.5"
                    min={10}
                    max={120}
                    value={customSheetH}
                    onChange={(e) => setCustomSheetH(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </label>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <label className="text-slate-600">
                Jarak antar plat (cm)
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={2}
                  value={gapCm}
                  onChange={(e) =>
                    setGapCm(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
              <label className="text-slate-600">
                Margin kertas (cm)
                <input
                  type="number"
                  step="0.2"
                  min={0.3}
                  max={5}
                  value={marginCm}
                  onChange={(e) =>
                    setMarginCm(Math.max(0.3, Number(e.target.value) || 1))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
            </div>
          </div>

          {/* Kolom 3: Sumber Data */}
          <div className="space-y-2 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">Sumber Data</span>
              <div className="inline-flex rounded border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setDataSource("database")}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    dataSource === "database"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Database
                </button>
                <button
                  type="button"
                  onClick={() => setDataSource("manual")}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    dataSource === "manual"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600"
                  }`}
                >
                  Tempel Teks
                </button>
              </div>
            </div>

            {dataSource === "database" ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={rtFilter}
                    onChange={(e) =>
                      setRtFilter(
                        e.target.value === "semua"
                          ? "semua"
                          : Number(e.target.value)
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="semua">Semua RT ({rumahList.length})</option>
                    <option value="1">RT 001</option>
                    <option value="2">RT 002</option>
                    <option value="3">RT 003</option>
                    <option value="4">RT 004</option>
                  </select>
                  <input
                    type="text"
                    value={rwText}
                    onChange={(e) => setRwText(e.target.value)}
                    placeholder="RW (mis. 003)"
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={selectedIdsText}
                  onChange={(e) => setSelectedIdsText(e.target.value)}
                  placeholder="Nomor tertentu (opsional, mis: 1, 12, 91)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </>
            ) : (
              <div className="space-y-1">
                <textarea
                  rows={3}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="nomor, nama, RT, RW"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono"
                />
                {skippedLines.length > 0 ? (
                  <p className="text-[11px] text-amber-700">
                    Baris dilewati (kolom tidak lengkap): {skippedLines.join(", ")}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {assetError || errorMsg ? (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {assetError || errorMsg}
          </div>
        ) : null}
      </div>

      {/* Preview Halaman Cetak */}
      <div className="space-y-6 flex flex-col items-center overflow-x-auto pb-8">
        {layoutGrid.pages.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-sm text-slate-600 border border-slate-300">
            Tidak ada data rumah untuk dicetak.
          </div>
        ) : (
          layoutGrid.pages.map((pageItems, pageIdx) => (
            <div
              key={pageIdx}
              className="space-y-1 flex flex-col items-center print:break-after-page"
            >
              <span className="text-xs font-medium text-slate-600 print:hidden">
                Halaman {pageIdx + 1} dari {layoutGrid.pages.length} ({sheetSize.widthCm}{" "}
                &times; {sheetSize.heightCm} cm)
              </span>

              <div
                style={{
                  width: `${sheetSize.widthCm * PX_PER_CM}px`,
                  height: `${sheetSize.heightCm * PX_PER_CM}px`,
                  padding: `${marginCm * PX_PER_CM}px`,
                }}
                className="bg-white shadow-lg border border-slate-300 print:shadow-none print:border-0 flex items-center justify-center"
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${layoutGrid.cols}, ${
                      layoutGrid.safeW * PX_PER_CM
                    }px)`,
                    gap: `${gapCm * PX_PER_CM}px`,
                  }}
                >
                  {pageItems.map((row, itemIdx) => (
                    <PlateCanvasPreview
                      key={`${row[0]}-${itemIdx}`}
                      bg={bgImage}
                      assetsReady={assetsReady}
                      row={row}
                      widthPx={layoutGrid.safeW * PX_PER_CM}
                      heightPx={layoutGrid.safeH * PX_PER_CM}
                    />
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
