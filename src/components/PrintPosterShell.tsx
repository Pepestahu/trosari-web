"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { domToPng } from "modern-screenshot";
import { jsPDF } from "jspdf";
import HelpButton from "@/components/HelpButton";
import {
  type Fasum,
  type GeoJSONData,
  type LapisanKode,
  type RumahAdmin,
  type RumahStyle,
  type ZoomSensitivity,
  RT_COLORS,
  ZOOM_SENSITIVITY_CONFIG,
  formatNoRumah,
} from "@/types/peta";

const PrintMap = dynamic(() => import("@/components/map/PrintMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-slate-100 text-slate-500 text-xs">
      Memuat peta cetak...
    </div>
  ),
});

interface PrintPosterShellProps {
  rumahList: RumahAdmin[];
  fasumList: Fasum[];
  lapisanMap: Partial<Record<LapisanKode, GeoJSONData>>;
}

type PaperPreset = "A3" | "A4" | "A2" | "F4" | "custom";

const PAPER_PRESETS: Record<
  Exclude<PaperPreset, "custom">,
  { label: string; widthMm: number; heightMm: number }
> = {
  A3: { label: "A3 (297 × 420 mm)", widthMm: 297, heightMm: 420 },
  A4: { label: "A4 (210 × 297 mm)", widthMm: 210, heightMm: 297 },
  A2: { label: "A2 (420 × 594 mm)", widthMm: 420, heightMm: 594 },
  F4: { label: "F4 / Folio (215 × 330 mm)", widthMm: 215, heightMm: 330 },
};

export default function PrintPosterShell({
  rumahList,
  fasumList,
  lapisanMap,
}: PrintPosterShellProps) {
  const posterRef = useRef<HTMLElement | null>(null);
  const [basemap, setBasemap] = useState<"satelit" | "osm">("satelit");
  const [zoomSensitivity, setZoomSensitivity] =
    useState<ZoomSensitivity>("sedang");
  const [rumahStyle, setRumahStyle] = useState<RumahStyle>("ikon");
  const [antiOverlap, setAntiOverlap] = useState(true);
  const [paperPreset, setPaperPreset] = useState<PaperPreset>("A3");
  const [customWidthMm, setCustomWidthMm] = useState("297");
  const [customHeightMm, setCustomHeightMm] = useState("420");
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageDimensions = useMemo(() => {
    if (paperPreset !== "custom") {
      return PAPER_PRESETS[paperPreset];
    }
    const w = Math.max(100, Math.min(2000, Number(customWidthMm) || 297));
    const h = Math.max(100, Math.min(2000, Number(customHeightMm) || 420));
    return { label: "Custom", widthMm: w, heightMm: h };
  }, [paperPreset, customWidthMm, customHeightMm]);

  const rumahByRt = useMemo(() => {
    const groups: Record<number, RumahAdmin[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const r of rumahList) {
      if (groups[r.rt]) {
        groups[r.rt].push(r);
      }
    }
    for (const rt of [1, 2, 3, 4]) {
      groups[rt].sort((a, b) => a.no_rumah - b.no_rumah);
    }
    return groups;
  }, [rumahList]);

  async function handleDownloadPdf() {
    if (!posterRef.current) return;
    setErrorMsg(null);
    setDownloading(true);

    try {
      const node = posterRef.current;
      const dataUrl = await domToPng(node, {
        scale: 2,
        backgroundColor: "#ffffff",
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Gagal memuat hasil tangkapan peta."));
      });

      const { widthMm, heightMm } = pageDimensions;
      const orientation = widthMm > heightMm ? "landscape" : "portrait";
      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: [widthMm, heightMm],
      });

      const marginMm = 5;
      const availW = widthMm - marginMm * 2;
      const availH = heightMm - marginMm * 2;
      const imgRatio = img.width / img.height;
      const pageRatio = availW / availH;

      let renderW = availW;
      let renderH = availW / imgRatio;
      if (imgRatio < pageRatio) {
        renderH = availH;
        renderW = availH * imgRatio;
      }

      const offsetX = (widthMm - renderW) / 2;
      const offsetY = (heightMm - renderH) / 2;

      pdf.addImage(dataUrl, "PNG", offsetX, offsetY, renderW, renderH, undefined, "FAST");
      const dateStr = new Date().toISOString().slice(0, 10);
      pdf.save(`peta-trosari1-${paperPreset.toLowerCase()}-${dateStr}.pdf`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal membuat PDF: ${err.message}`
          : "Gagal membuat file PDF. Coba lagi."
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-200 py-4 px-2 sm:px-6 print:bg-white print:p-0">
      {/* Toolbar Kontrol (disembunyikan saat print/PDF) */}
      <div className="max-w-[1050px] mx-auto mb-4 rounded-xl bg-white border border-slate-300 p-3 space-y-3 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Admin
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <HelpButton
              compact
              title="Panduan Cetak Peta PDF"
              items={[
                {
                  label: "Satelit / Peta OSM & Sensitivitas Zoom",
                  desc: "Atur tampilan peta dasar serta kehalusan zoom sebelum mengatur bingkai peta yang ingin dicetak.",
                },
                {
                  label: "Gaya Nomor & Anti Tumpang Tindih",
                  desc: "Pilih Ikon + Nomor dengan Anti Tumpang Tindih aktif agar angka nomor rumah otomatis bergeser rapi tanpa saling menimpa.",
                },
                {
                  label: "Ukuran Kertas & Unduh PDF",
                  desc: "Pilih template (A3, A4, A2, F4) atau Custom (mm), lalu klik Unduh PDF untuk langsung mengunduh poster.",
                },
              ]}
            />
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setBasemap("satelit")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  basemap === "satelit"
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Satelit
              </button>
              <button
                type="button"
                onClick={() => setBasemap("osm")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  basemap === "osm"
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Peta OSM
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {downloading ? "Membuat PDF..." : "Unduh PDF"}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Pengaturan Template Size & Custom Size */}
        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="paper-preset" className="font-semibold text-slate-700">
              Ukuran Kertas PDF:
            </label>
            <select
              id="paper-preset"
              value={paperPreset}
              onChange={(e) => setPaperPreset(e.target.value as PaperPreset)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="A3">{PAPER_PRESETS.A3.label}</option>
              <option value="A4">{PAPER_PRESETS.A4.label}</option>
              <option value="A2">{PAPER_PRESETS.A2.label}</option>
              <option value="F4">{PAPER_PRESETS.F4.label}</option>
              <option value="custom">Custom (atur sendiri mm)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Sensitivitas Zoom:</span>
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50">
              {(["halus", "sedang", "cepat"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setZoomSensitivity(mode)}
                  className={`rounded-md px-2 py-1 text-xs font-medium ${
                    zoomSensitivity === mode
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {ZOOM_SENSITIVITY_CONFIG[mode].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Gaya Nomor:</span>
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setRumahStyle("ikon")}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  rumahStyle === "ikon"
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Ikon + Nomor
              </button>
              <button
                type="button"
                onClick={() => setRumahStyle("pill")}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  rumahStyle === "pill"
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Pil
              </button>
            </div>
          </div>

          {rumahStyle === "ikon" ? (
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={antiOverlap}
                onChange={(e) => setAntiOverlap(e.target.checked)}
                className="h-3.5 w-3.5 accent-blue-600"
              />
              Anti Tumpang Tindih
            </label>
          ) : null}

          {paperPreset === "custom" ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-slate-600">
                Lebar (mm):
                <input
                  type="number"
                  min={100}
                  max={2000}
                  value={customWidthMm}
                  onChange={(e) => setCustomWidthMm(e.target.value)}
                  className="ml-1.5 w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
              <label className="text-slate-600">
                Tinggi (mm):
                <input
                  type="number"
                  min={100}
                  max={2000}
                  value={customHeightMm}
                  onChange={(e) => setCustomHeightMm(e.target.value)}
                  className="ml-1.5 w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                />
              </label>
            </div>
          ) : (
            <span className="text-slate-500">
              Output: {pageDimensions.widthMm} &times; {pageDimensions.heightMm} mm
            </span>
          )}
        </div>

        {errorMsg ? (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        ) : null}
      </div>

      {/* Kanvas Poster Cetak */}
      <article
        ref={posterRef}
        className="max-w-[1050px] mx-auto bg-white border-2 border-slate-900 p-3 sm:p-4 shadow-lg print:shadow-none print:max-w-none print:w-full print:border print:p-2"
      >
        {/* Header */}
        <header className="border-2 border-slate-900 px-3 py-2.5 mb-2.5 grid grid-cols-[90px_1fr_160px] sm:grid-cols-[120px_1fr_210px] items-center gap-3">
          <div className="flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/kabupaten-gunungkidul.png"
              alt="Logo Kabupaten Gunungkidul"
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </div>

          <div className="text-center">
            <h1 className="text-lg sm:text-2xl font-black tracking-wide text-slate-900 font-serif">
              PETA PADUKUHAN TROSARI 1
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-800 mt-0.5">
              KALURAHAN TEPUS, KAPANEWON TEPUS
            </p>
            <p className="text-xs sm:text-sm font-semibold text-slate-800">
              KABUPATEN GUNUNGKIDUL
            </p>
          </div>

          <div className="flex justify-end">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Logo Universitas Duta Bangsa Surakarta & KKN-T Kelompok 40 2026"
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </div>
        </header>

        {/* Wilayah Map */}
        <div className="border-2 border-slate-900 h-[430px] sm:h-[520px] print:h-[440px] mb-3 overflow-hidden">
          <PrintMap
            rumahList={rumahList}
            fasumList={fasumList}
            lapisanMap={lapisanMap}
            basemap={basemap}
            zoomSensitivity={zoomSensitivity}
            rumahStyle={rumahStyle}
            antiOverlap={antiOverlap}
          />
        </div>

        {/* Daftar Pemilik Rumah per RT + Legenda */}
        <div className="grid grid-cols-2 sm:grid-cols-5 print:grid-cols-5 gap-2 items-start">
          {[1, 2, 3, 4].map((rt) => {
            const color = RT_COLORS[rt];
            const items = rumahByRt[rt] ?? [];
            return (
              <div key={rt} className="text-[9px] leading-tight">
                <h2 className="font-bold text-[10px] text-slate-900 mb-0.5">
                  RT 00{rt}
                </h2>
                <table className="w-full border-collapse border border-slate-800">
                  <thead>
                    <tr style={{ backgroundColor: color, color: "#ffffff" }}>
                      <th className="border border-slate-800 px-1 py-0.5 text-center w-9">
                        nomor
                      </th>
                      <th className="border border-slate-800 px-1 py-0.5 text-left">
                        nama
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id}>
                        <td
                          className="border border-slate-800 px-1 py-[1px] text-center font-bold text-white"
                          style={{ backgroundColor: color }}
                        >
                          {formatNoRumah(r.no_rumah)}
                        </td>
                        <td className="border border-slate-800 px-1 py-[1px] font-medium text-slate-900 uppercase truncate max-w-[120px]">
                          {r.nama}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}

          {/* Kolom Legenda */}
          <div className="col-span-2 sm:col-span-1 print:col-span-1 border border-slate-800 p-2 text-[9px] space-y-2">
            <div>
              <h3 className="font-bold text-[10px] text-slate-900 mb-1 uppercase">
                Fasilitas Umum
              </h3>
              <ul className="space-y-1">
                {[
                  { label: "balai dusun", bg: "#4f46e5" },
                  { label: "masjid", bg: "#059669" },
                  { label: "pos kamling", bg: "#d97706" },
                  { label: "tower", bg: "#e11d48" },
                  { label: "bak umum", bg: "#0284c7" },
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.bg }}
                    />
                    <span className="text-slate-800">{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-[10px] text-slate-900 mb-1 uppercase">
                Batas Wilayah RT
              </h3>
              <ul className="space-y-1">
                {[
                  { label: "RT 1", color: RT_COLORS[1] },
                  { label: "RT 2", color: RT_COLORS[2] },
                  { label: "RT 3", color: RT_COLORS[3] },
                  { label: "RT 4", color: RT_COLORS[4] },
                  { label: "Sultan Ground", color: "#78716c" },
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-3.5 border shrink-0"
                      style={{
                        borderColor: item.color,
                        backgroundColor: `${item.color}33`,
                      }}
                    />
                    <span className="text-slate-800">{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-[10px] text-slate-900 mb-1 uppercase">
                Titik Rumah &amp; Batas
              </h3>
              <ul className="space-y-1">
                {[1, 2, 3, 4].map((rt) => (
                  <li key={rt} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: RT_COLORS[rt] }}
                    />
                    <span className="text-slate-800">RT 00{rt}</span>
                  </li>
                ))}
                <li className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-3.5 border-2 border-dashed border-slate-900 shrink-0" />
                  <span className="text-slate-800">batas dusun</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 bg-amber-500 shrink-0" />
                  <span className="text-slate-800">jalan</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
