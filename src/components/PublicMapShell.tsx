"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Layers, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { jsPDF } from "jspdf";
import HelpButton from "@/components/HelpButton";
import { drawPlatToCanvas, gambarPlat, loadPlatAssets } from "@/lib/platRenderer";
import type { BasemapMode, LayerVisibility } from "@/components/map/PublicMap";
import {
  type Fasum,
  type GeoJSONData,
  type LapisanKode,
  type RumahPublik,
  type RumahStyle,
  type ZoomSensitivity,
  RT_BG_CLASSES,
  ZOOM_SENSITIVITY_CONFIG,
  formatNoRumah,
} from "@/types/peta";

const PublicMap = dynamic(() => import("@/components/map/PublicMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-slate-100 text-slate-500 text-sm">
      Memuat peta Trosari 1...
    </div>
  ),
});

interface PublicMapShellProps {
  rumahList: RumahPublik[];
  fasumList: Fasum[];
  lapisanMap: Partial<Record<LapisanKode, GeoJSONData>>;
}

export default function PublicMapShell({
  rumahList,
  fasumList,
  lapisanMap,
}: PublicMapShellProps) {
  const [rtFilter, setRtFilter] = useState<number | "semua">("semua");
  const [fasumJenisFilter, setFasumJenisFilter] = useState<string>("semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRumahId, setSelectedRumahId] = useState<number | null>(null);
  const [selectedFasumId, setSelectedFasumId] = useState<number | null>(null);
  const [platBg, setPlatBg] = useState<HTMLImageElement | null>(null);
  const [downloadingPlat, setDownloadingPlat] = useState(false);
  const platCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedRumah = useMemo(
    () => rumahList.find((r) => r.id === selectedRumahId) ?? null,
    [rumahList, selectedRumahId]
  );

  useEffect(() => {
    if (!selectedRumah || platBg) return;
    let cancelled = false;
    loadPlatAssets()
      .then((bg) => {
        if (!cancelled) setPlatBg(bg);
      })
      .catch(() => {
        // Abaikan jika gagal memuat aset plakat
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRumah, platBg]);

  useEffect(() => {
    if (!selectedRumah || !platBg || !platCanvasRef.current) return;
    drawPlatToCanvas(platCanvasRef.current, platBg, [
      String(selectedRumah.no_rumah),
      selectedRumah.nama || `Rumah ${formatNoRumah(selectedRumah.no_rumah)}`,
      String(selectedRumah.rt),
      "003",
    ]);
  }, [selectedRumah, platBg]);

  function handleDownloadPlatA4() {
    if (!selectedRumah || !platBg) return;
    setDownloadingPlat(true);
    try {
      const noStr = formatNoRumah(selectedRumah.no_rumah);
      const cv = gambarPlat(platBg, [
        String(selectedRumah.no_rumah),
        selectedRumah.nama || `Rumah ${noStr}`,
        String(selectedRumah.rt),
        "003",
      ]);
      const dataUrl = cv.toDataURL("image/png");

      // A4 Portrait (210 x 297 mm), ukuran plat fix 20 x 9 cm (200 x 90 mm)
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const plateW = 200;
      const plateH = 90;
      const x = (210 - plateW) / 2; // 5 mm
      const y = 20;

      pdf.addImage(dataUrl, "PNG", x, y, plateW, plateH, undefined, "FAST");
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `Plakat Rumah No. ${noStr} - Ukuran cetak: 20 x 9 cm (cetak skala 100% / Actual Size pada kertas A4)`,
        105,
        y + plateH + 8,
        { align: "center" }
      );

      pdf.save(`plakat-rumah-${noStr}-trosari1-A4.pdf`);
    } finally {
      setDownloadingPlat(false);
    }
  }
  const [basemap, setBasemap] = useState<BasemapMode>("satelit");
  const [zoomSensitivity, setZoomSensitivity] =
    useState<ZoomSensitivity>("sedang");
  const [rumahStyle, setRumahStyle] = useState<RumahStyle>("ikon");
  const [antiOverlap, setAntiOverlap] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [layers, setLayers] = useState<LayerVisibility>({
    batas_luar: true,
    batas_rt: true,
    jalan: true,
    fasum: true,
    rumah: true,
  });

  const filteredRumah = useMemo(() => {
    if (rtFilter === "semua") return rumahList;
    return rumahList.filter((r) => r.rt === rtFilter);
  }, [rumahList, rtFilter]);

  const fasumJenisOptions = useMemo(() => {
    return Array.from(new Set(fasumList.map((f) => f.jenis))).sort((a, b) =>
      a.localeCompare(b, "id")
    );
  }, [fasumList]);

  const filteredFasum = useMemo(() => {
    if (fasumJenisFilter === "semua") return fasumList;
    return fasumList.filter((f) => f.jenis === fasumJenisFilter);
  }, [fasumList, fasumJenisFilter]);

  const rtCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const r of rumahList) {
      counts[r.rt] = (counts[r.rt] ?? 0) + 1;
    }
    return counts;
  }, [rumahList]);

  const searchResults = useMemo(() => {
    const raw = searchQuery.trim().toLowerCase();
    const numQ = raw.replace(/^0+/, "");
    if (!raw) return [];
    return rumahList
      .filter((r) => {
        const padded = formatNoRumah(r.no_rumah);
        const matchNum =
          padded.includes(raw) || (numQ.length > 0 && String(r.no_rumah).includes(numQ));
        const matchName = r.nama ? r.nama.toLowerCase().includes(raw) : false;
        return matchNum || matchName;
      })
      .slice(0, 8);
  }, [rumahList, searchQuery]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searchResults.length > 0) {
      const target = searchResults[0];
      setRtFilter("semua");
      setSelectedRumahId(target.id);
      setPanelOpen(false);
    }
  }

  function toggleLayer(key: keyof LayerVisibility) {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="flex flex-col h-dvh w-full overflow-hidden bg-slate-50">
      {/* Header */}
      <header className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <MapPin className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              Peta Padukuhan Trosari 1
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Kalurahan Tepus, Gunungkidul &middot; {rumahList.length} Rumah
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <HelpButton
            compact
            title="Panduan Peta Publik Trosari 1"
            items={[
              {
                label: "Cari Nomor atau Nama",
                desc: "Ketik nomor rumah (misal 012) atau nama pemilik, lalu klik hasilnya untuk langsung zoom ke lokasi rumah.",
              },
              {
                label: "Filter per RT",
                desc: "Memilih RT 001–004 otomatis memfokuskan zoom ke wilayah RT tersebut dan meredupkan warna RT lainnya.",
              },
              {
                label: "Fasilitas Umum & Tombol Geser",
                desc: "Pilih jenis fasum untuk langsung zoom ke titiknya, lalu gunakan tombol Sebelumnya / Berikutnya untuk bergeser antar titik (misal Bak Umum 1–6).",
              },
              {
                label: "Preview & Unduh Plakat A4 (20×9 cm)",
                desc: "Klik titik rumah mana saja untuk melihat identitas pemilik, preview plakat, dan tombol Unduh Plakat PDF ukuran A4 (skala tetap 20×9 cm).",
              },
              {
                label: "Satelit / Peta OSM & Sensitivitas Zoom",
                desc: "Gunakan tombol Satelit | Peta OSM di pojok kanan atas peta, serta atur Sensitivitas Zoom & Gaya Penanda di panel kontrol.",
              },
            ]}
          />
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="md:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {panelOpen ? <X className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
            Kontrol
          </button>
          <Link
            href="/admin"
            className="inline-flex items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Admin
          </Link>
        </div>
      </header>

      {/* Main content */}
      <div className="relative flex-1 flex overflow-hidden">
        {/* Sidebar kontrol (desktop selalu tampil, mobile toggle) */}
        <aside
          className={`${
            panelOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          } absolute md:static inset-y-0 left-0 z-10 w-72 sm:w-80 bg-white border-r border-slate-200 p-4 overflow-y-auto transition-transform duration-200 space-y-5 shadow-lg md:shadow-none`}
        >
          {/* Cari nomor rumah */}
          <section className="space-y-2">
            <label
              htmlFor="cari-rumah"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 block"
            >
              Cari Nomor atau Nama
            </label>
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="cari-rumah"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Contoh: 012 atau Tukiran"
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </form>
            {searchQuery.trim() && (
              <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 bg-slate-50">
                {searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-500">
                    Rumah tidak ditemukan.
                  </p>
                ) : (
                  searchResults.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setRtFilter("semua");
                        setSelectedRumahId(r.id);
                        setPanelOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-800 truncate">
                        No. {formatNoRumah(r.no_rumah)}
                        {r.nama ? ` — ${r.nama}` : ""}
                      </span>
                      <span className="text-slate-500 shrink-0">RT 00{r.rt}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </section>

          {/* Filter RT */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Filter per RT
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setRtFilter("semua")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                  rtFilter === "semua"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                Semua
              </button>
              {[1, 2, 3, 4].map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => setRtFilter(rt)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                    rtFilter === rt
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  RT 00{rt}
                </button>
              ))}
            </div>
          </section>

          {/* Pilih & Filter Fasilitas Umum */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Fasilitas Umum ({filteredFasum.length})
            </h2>
            <select
              value={fasumJenisFilter}
              onChange={(e) => {
                const nextJenis = e.target.value;
                setFasumJenisFilter(nextJenis);
                if (nextJenis === "semua") {
                  setSelectedFasumId(null);
                } else {
                  const first = fasumList.find((f) => f.jenis === nextJenis);
                  if (first) {
                    setSelectedRumahId(null);
                    setSelectedFasumId(first.id);
                    setLayers((prev) => ({ ...prev, fasum: true }));
                  }
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="semua">Semua Jenis Fasum</option>
              {fasumJenisOptions.map((jenis) => (
                <option key={jenis} value={jenis} className="capitalize">
                  {jenis}
                </option>
              ))}
            </select>
            <select
              value={selectedFasumId ?? ""}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setSelectedRumahId(null);
                setSelectedFasumId(val);
                if (val !== null) {
                  setLayers((prev) => ({ ...prev, fasum: true }));
                  setPanelOpen(false);
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">-- Zoom ke lokasi fasum --</option>
              {filteredFasum.map((f, idx) => (
                <option key={f.id} value={f.id}>
                  {f.jenis.toUpperCase()}
                  {f.nama ? ` - ${f.nama}` : ` ${idx + 1}`}
                </option>
              ))}
            </select>
            {filteredFasum.length > 0 ? (
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const curIdx = filteredFasum.findIndex(
                      (f) => f.id === selectedFasumId
                    );
                    const prevIdx =
                      curIdx <= 0 ? filteredFasum.length - 1 : curIdx - 1;
                    setSelectedRumahId(null);
                    setSelectedFasumId(filteredFasum[prevIdx].id);
                    setLayers((prev) => ({ ...prev, fasum: true }));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Sebelumnya
                </button>
                <span className="text-[11px] font-medium text-slate-600">
                  {selectedFasumId !== null
                    ? `${Math.max(
                        1,
                        filteredFasum.findIndex((f) => f.id === selectedFasumId) + 1
                      )} / ${filteredFasum.length}`
                    : `0 / ${filteredFasum.length}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const curIdx = filteredFasum.findIndex(
                      (f) => f.id === selectedFasumId
                    );
                    const nextIdx =
                      curIdx === -1 || curIdx >= filteredFasum.length - 1
                        ? 0
                        : curIdx + 1;
                    setSelectedRumahId(null);
                    setSelectedFasumId(filteredFasum[nextIdx].id);
                    setLayers((prev) => ({ ...prev, fasum: true }));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  Berikutnya
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </section>

          {/* Ringkasan per RT */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ringkasan Rumah per RT
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {[1, 2, 3, 4].map((rt) => (
                <div
                  key={rt}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${RT_BG_CLASSES[rt]}`} />
                    <span className="text-xs font-medium text-slate-700">RT 00{rt}</span>
                  </div>
                  <span className="text-sm font-bold text-slate-900">{rtCounts[rt]}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Pilihan Basemap */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tampilan Peta Dasar
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setBasemap("osm")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                  basemap === "osm"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                Peta Jalan (OSM)
              </button>
              <button
                type="button"
                onClick={() => setBasemap("satelit")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                  basemap === "satelit"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                Citra Satelit
              </button>
            </div>
          </section>

          {/* Sensitivitas Zoom */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Sensitivitas Zoom
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              {(["halus", "sedang", "cepat"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setZoomSensitivity(mode)}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium border ${
                    zoomSensitivity === mode
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {ZOOM_SENSITIVITY_CONFIG[mode].label}
                </button>
              ))}
            </div>
          </section>

          {/* Gaya Nomor Rumah */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Gaya Penanda Rumah
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setRumahStyle("ikon")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                  rumahStyle === "ikon"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                Ikon + Nomor
              </button>
              <button
                type="button"
                onClick={() => setRumahStyle("pill")}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                  rumahStyle === "pill"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                Pil Nomor
              </button>
            </div>
            {rumahStyle === "ikon" ? (
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50">
                <span className="text-xs font-medium text-slate-700">
                  Anti Tumpang Tindih
                </span>
                <input
                  type="checkbox"
                  checked={antiOverlap}
                  onChange={(e) => setAntiOverlap(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>
            ) : null}
          </section>

          {/* Toggle Layer */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5" />
              Lapisan Peta
            </h2>
            <div className="space-y-1.5 text-sm">
              {(
                [
                  { key: "rumah", label: `Titik Rumah (${filteredRumah.length})` },
                  { key: "fasum", label: `Fasilitas Umum (${fasumList.length})` },
                  { key: "jalan", label: "Jaringan Jalan" },
                  { key: "batas_rt", label: "Batas RT" },
                  { key: "batas_luar", label: "Batas Luar Padukuhan" },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
                >
                  <span className="text-xs font-medium text-slate-700">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={layers[item.key]}
                    onChange={() => toggleLayer(item.key)}
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
              ))}
            </div>
          </section>
        </aside>

        {/* Peta */}
        <main className="flex-1 relative h-full">
          <div className="absolute top-3 right-3 z-1000 inline-flex rounded-lg bg-white/95 border border-slate-300 shadow-sm p-0.5">
            <button
              type="button"
              onClick={() => setBasemap("satelit")}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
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
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                basemap === "osm"
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Peta OSM
            </button>
          </div>
          <PublicMap
            rumahList={filteredRumah}
            fasumList={filteredFasum}
            lapisanMap={lapisanMap}
            layers={layers}
            basemap={basemap}
            zoomSensitivity={zoomSensitivity}
            rumahStyle={rumahStyle}
            antiOverlap={antiOverlap}
            rtFilter={rtFilter}
            selectedRumahId={selectedRumahId}
            selectedFasumId={selectedFasumId}
            onSelectRumah={(r) => {
              setSelectedFasumId(null);
              setSelectedRumahId(r.id);
            }}
            onSelectFasum={(f) => {
              setSelectedRumahId(null);
              setSelectedFasumId(f.id);
            }}
          />

          {/* Kartu Identitas & Preview Plakat Penomoran Rumah */}
          {selectedRumah ? (
            <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-88 z-1000 rounded-xl bg-white/95 backdrop-blur border border-slate-300 shadow-lg p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Rumah No. {formatNoRumah(selectedRumah.no_rumah)} &middot; RT 00
                    {selectedRumah.rt}
                  </p>
                  <p className="text-sm font-semibold text-emerald-800 truncate">
                    {selectedRumah.nama || "Nama belum tersedia"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRumahId(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Tutup preview plakat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                {platBg ? (
                  <canvas
                    ref={platCanvasRef}
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Memuat preview plakat...
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleDownloadPlatA4}
                disabled={!platBg || downloadingPlat}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingPlat
                  ? "Menyiapkan PDF..."
                  : "Unduh Plakat PDF (A4, 20 × 9 cm)"}
              </button>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
