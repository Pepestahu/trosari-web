"use client";

import { Bree_Serif } from "next/font/google";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, Lock, Printer } from "lucide-react";
import { domToPng } from "modern-screenshot";
import { jsPDF } from "jspdf";
import { type RumahAdmin, formatNoRumah } from "@/types/peta";

const breeSerif = Bree_Serif({
  weight: "400",
  subsets: ["latin"],
});

interface PrintNumberPlatesShellProps {
  rumahList: RumahAdmin[];
}

type SheetPreset = "A3+" | "A3" | "A4" | "custom";

const SHEET_PRESETS: Record<
  Exclude<SheetPreset, "custom">,
  { label: string; widthCm: number; heightCm: number }
> = {
  "A3+": { label: "A3+ (47 × 31 cm)", widthCm: 47, heightCm: 31 },
  A3: { label: "A3 Landscape (42 × 29.7 cm)", widthCm: 42, heightCm: 29.7 },
  A4: { label: "A4 Portrait (21 × 29.7 cm)", widthCm: 21, heightCm: 29.7 },
};

const ASPECT_RATIO = 20 / 9; // 20 x 9 cm

function getAdaptiveNameFontPx(nama: string, scale: number): number {
  const len = nama.trim().length;
  let base = 24;
  if (len > 18) base = 16;
  else if (len > 14) base = 18;
  else if (len > 11) base = 21;
  return Math.max(10, Math.round(base * scale));
}

export default function PrintNumberPlatesShell({
  rumahList,
}: PrintNumberPlatesShellProps) {
  const [rtFilter, setRtFilter] = useState<number | "semua">("semua");
  const [selectedIdsText, setSelectedIdsText] = useState("");
  const [rwText, setRwText] = useState("003");
  const [alamatText, setAlamatText] = useState(
    "Padukuhan Trosari I, Kalurahan Tepus,\nKap. Tepus, Gunungkidul, D.I. Yogyakarta"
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

  const [downloading, setDownloading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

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

  const filteredRumah = useMemo(() => {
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
    return list;
  }, [rumahList, rtFilter, selectedIdsText]);

  const layoutGrid = useMemo(() => {
    const safeW = Math.max(4, plateWidthCm || 20);
    const safeH = Math.max(1.8, plateHeightCm || 9);
    const availW = Math.max(safeW, sheetSize.widthCm - marginCm * 2);
    const availH = Math.max(safeH, sheetSize.heightCm - marginCm * 2);

    const cols = Math.max(1, Math.floor((availW + gapCm) / (safeW + gapCm)));
    const rows = Math.max(1, Math.floor((availH + gapCm) / (safeH + gapCm)));
    const perPage = cols * rows;

    const pages: RumahAdmin[][] = [];
    for (let i = 0; i < filteredRumah.length; i += perPage) {
      pages.push(filteredRumah.slice(i, i + perPage));
    }

    return { cols, rows, perPage, pages, safeW, safeH };
  }, [filteredRumah, plateWidthCm, plateHeightCm, gapCm, sheetSize, marginCm]);

  // Skala preview layar (1 cm = 22 px di preview agar pas di layar)
  const PX_PER_CM = 22;
  const plateScale = layoutGrid.safeW / 20;

  async function handleDownloadPdf() {
    if (layoutGrid.pages.length === 0) return;
    setErrorMsg(null);
    setDownloading(true);

    try {
      const widthMm = sheetSize.widthCm * 10;
      const heightMm = sheetSize.heightCm * 10;
      const orientation = widthMm >= heightMm ? "landscape" : "portrait";

      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: [widthMm, heightMm],
      });

      for (let i = 0; i < layoutGrid.pages.length; i++) {
        const pageEl = pageRefs.current[i];
        if (!pageEl) continue;

        setProgressText(
          `Merender halaman ${i + 1} dari ${layoutGrid.pages.length}...`
        );

        const dataUrl = await domToPng(pageEl, {
          scale: 2,
          backgroundColor: "#ffffff",
        });

        if (i > 0) {
          pdf.addPage([widthMm, heightMm], orientation);
        }
        pdf.addImage(dataUrl, "PNG", 0, 0, widthMm, heightMm, undefined, "FAST");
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
                {filteredRumah.length} plat &middot; {layoutGrid.cols} kolom &times;{" "}
                {layoutGrid.rows} baris ({layoutGrid.perPage} plat/halaman) &middot;{" "}
                {layoutGrid.pages.length} halaman
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading || filteredRumah.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {downloading ? progressText || "Membuat PDF..." : "Unduh PDF"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredRumah.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Pengaturan Ukuran Plat (Lock Aspect Ratio 20:9), Kertas & Filter */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200 text-xs">
          {/* Kolom 1: Ukuran Plat (Rasio Terkunci) */}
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
                  onChange={(e) => setGapCm(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
              <label className="text-slate-600">
                Margin kertas (cm)
                <input
                  type="number"
                  step="0.2"
                  min={0.5}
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

          {/* Kolom 3: Filter & Teks Plat */}
          <div className="space-y-2 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <span className="block font-semibold text-slate-800">
              Filter Rumah &amp; Keterangan
            </span>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={rtFilter}
                onChange={(e) =>
                  setRtFilter(
                    e.target.value === "semua" ? "semua" : Number(e.target.value)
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
            <textarea
              rows={2}
              value={alamatText}
              onChange={(e) => setAlamatText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] leading-tight"
            />
          </div>
        </div>

        {errorMsg ? (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        ) : null}
      </div>

      {/* Preview Halaman Cetak */}
      <div className="space-y-6 flex flex-col items-center overflow-x-auto pb-8">
        {layoutGrid.pages.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-sm text-slate-600 border border-slate-300">
            Tidak ada rumah yang cocok dengan filter tersebut.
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
                ref={(el) => {
                  pageRefs.current[pageIdx] = el;
                }}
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
                  {pageItems.map((r) => {
                    const plateW = layoutGrid.safeW * PX_PER_CM;
                    const plateH = layoutGrid.safeH * PX_PER_CM;
                    const numPx = Math.round(72 * plateScale);
                    const rtPx = Math.round(30 * plateScale);
                    const namePx = getAdaptiveNameFontPx(r.nama, plateScale);
                    const addrPx = Math.max(7, Math.round(10.5 * plateScale));
                    const logoH = Math.max(18, Math.round(38 * plateScale));
                    const goldShadow =
                      "-1px -1px 0 #d4af37, 1px -1px 0 #d4af37, -1px 1px 0 #d4af37, 1px 1px 0 #d4af37";

                    return (
                      <div
                        key={r.id}
                        style={{
                          width: `${plateW}px`,
                          height: `${plateH}px`,
                          backgroundColor: "#0b4f2c",
                          border: `${Math.max(1, Math.round(2 * plateScale))}px solid #d4af37`,
                          padding: `${Math.round(8 * plateScale)}px ${Math.round(
                            12 * plateScale
                          )}px`,
                        }}
                        className={`${breeSerif.className} relative flex flex-col justify-between overflow-hidden select-none`}
                      >
                        {/* Baris Atas: Logo + Alamat */}
                        <div
                          style={{
                            borderBottom: `${Math.max(
                              1,
                              Math.round(2 * plateScale)
                            )}px solid #d4af37`,
                            paddingBottom: `${Math.round(4 * plateScale)}px`,
                          }}
                          className="flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/kabupaten-gunungkidul.png"
                              alt="Gunungkidul"
                              style={{ height: `${logoH}px` }}
                              className="w-auto object-contain bg-white/90 rounded p-0.5"
                            />
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/logo.png"
                              alt="UDB KKN 40"
                              style={{ height: `${logoH}px` }}
                              className="w-auto object-contain bg-white/90 rounded p-0.5"
                            />
                          </div>
                          <div
                            style={{
                              fontSize: `${addrPx}px`,
                              color: "#fffefb",
                              lineHeight: 1.2,
                            }}
                            className="text-right whitespace-pre-line font-sans font-semibold"
                          >
                            {alamatText}
                          </div>
                        </div>

                        {/* Baris Bawah: Nomor Besar + RT/RW & Nama */}
                        <div className="flex-1 flex items-center justify-between gap-2 pt-1">
                          <div
                            style={{
                              fontSize: `${numPx}px`,
                              color: "#fffefb",
                              textShadow: goldShadow,
                              lineHeight: 0.95,
                            }}
                            className="tracking-tight shrink-0"
                          >
                            {formatNoRumah(r.no_rumah)}
                          </div>

                          <div className="flex flex-col items-end justify-center text-right min-w-0 flex-1">
                            <div
                              style={{
                                fontSize: `${rtPx}px`,
                                color: "#fffefb",
                                textShadow: goldShadow,
                                lineHeight: 1.05,
                              }}
                              className="whitespace-nowrap"
                            >
                              RT {formatNoRumah(r.rt)}, RW {rwText}
                            </div>
                            <div
                              style={{
                                fontSize: `${namePx}px`,
                                color: "#fffefb",
                                textShadow: goldShadow,
                                lineHeight: 1.1,
                              }}
                              className="uppercase truncate max-w-full mt-0.5"
                            >
                              {r.nama}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
