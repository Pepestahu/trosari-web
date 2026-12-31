"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Download,
  Edit3,
  Layers,
  LogOut,
  MapPin,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createFasumAction,
  createRumahAction,
  deleteFasumAction,
  deleteRumahAction,
  signOutAction,
  updateFasumAction,
  updateLapisanAction,
  updateRumahAction,
} from "@/app/admin/actions";
import HelpButton from "@/components/HelpButton";
import type { AdminBasemapMode, PickMode } from "@/components/map/AdminMap";
import {
  type Fasum,
  type GeoJSONData,
  type LapisanKode,
  type RumahAdmin,
  type ZoomSensitivity,
  RT_BG_CLASSES,
  ZOOM_SENSITIVITY_CONFIG,
  formatNoRumah,
} from "@/types/peta";

const AdminMap = dynamic(() => import("@/components/map/AdminMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-slate-100 text-slate-500 text-sm">
      Memuat peta admin...
    </div>
  ),
});

interface AdminDashboardProps {
  initialRumah: RumahAdmin[];
  initialFasum: Fasum[];
  initialLapisan: Partial<Record<LapisanKode, GeoJSONData>>;
  userEmail: string;
  initialAddRumah?: boolean;
  initialSelectedRumahId?: number | null;
}

type AdminTab = "rumah" | "fasum" | "jalan" | "batas";
type SortField = "no_rumah" | "nama" | "rt";

export default function AdminDashboard({
  initialRumah,
  initialFasum,
  initialLapisan,
  userEmail,
  initialAddRumah = false,
  initialSelectedRumahId = null,
}: AdminDashboardProps) {
  const [rumahList, setRumahList] = useState<RumahAdmin[]>(initialRumah);
  const [fasumList, setFasumList] = useState<Fasum[]>(initialFasum);
  const [lapisanMap, setLapisanMap] =
    useState<Partial<Record<LapisanKode, GeoJSONData>>>(initialLapisan);

  const [activeTab, setActiveTab] = useState<AdminTab>("rumah");
  const [searchQuery, setSearchQuery] = useState("");
  const [rtFilter, setRtFilter] = useState<number | "semua">("semua");
  const [sortField, setSortField] = useState<SortField>("no_rumah");
  const [sortAsc, setSortAsc] = useState(true);

  const [selectedRumahId, setSelectedRumahId] = useState<number | null>(
    initialSelectedRumahId
  );
  const [selectedFasumId, setSelectedFasumId] = useState<number | null>(null);
  const [basemap, setBasemap] = useState<AdminBasemapMode>("satelit");
  const [zoomSensitivity, setZoomSensitivity] =
    useState<ZoomSensitivity>("sedang");

  // Mode tambah/edit
  const [pickMode, setPickMode] = useState<PickMode>(
    initialAddRumah ? "rumah" : "none"
  );
  const [editingRumahId, setEditingRumahId] = useState<number | null>(null);
  const [editingFasumId, setEditingFasumId] = useState<number | null>(null);
  const [draftCoords, setDraftCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );

  // Form rumah
  const [formNoRumah, setFormNoRumah] = useState(() =>
    initialAddRumah && initialRumah.length > 0
      ? String(Math.max(...initialRumah.map((r) => r.no_rumah)) + 1)
      : initialAddRumah
      ? "1"
      : ""
  );
  const [formNama, setFormNama] = useState("");
  const [formRt, setFormRt] = useState("1");

  // Form fasum
  const [formFasumJenis, setFormFasumJenis] = useState("");
  const [formFasumNama, setFormFasumNama] = useState("");

  // Konfirmasi hapus
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: "rumah"; item: RumahAdmin }
    | { type: "fasum"; item: Fasum }
    | null
  >(null);

  // Upload & Edit lapisan
  const [uploadKode, setUploadKode] = useState<LapisanKode>("batas_rt");
  const [editingLayer, setEditingLayer] = useState<LapisanKode | null>(null);
  const [rtEditScope, setRtEditScope] = useState<string>("shared");
  const layerExporterRef = useRef<(() => GeoJSONData | null) | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    initialAddRumah
      ? {
          ok: true,
          text: "Klik lokasi rumah baru pada peta, lalu isi form di bawah.",
        }
      : null
  );
  const [isPending, startTransition] = useTransition();

  const registerLayerExporter = useCallback(
    (exporter: (() => GeoJSONData | null) | null) => {
      layerExporterRef.current = exporter;
    },
    []
  );

  const rtPolygonOptions = useMemo(() => {
    const features = lapisanMap.batas_rt?.features ?? [];
    return features
      .map((f) => (typeof f.properties?.RT === "string" ? f.properties.RT : ""))
      .filter((name) => name.length > 0);
  }, [lapisanMap.batas_rt]);

  const filteredRumah = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rumahList.filter((r) => {
      if (rtFilter !== "semua" && r.rt !== rtFilter) return false;
      if (!q) return true;
      return (
        formatNoRumah(r.no_rumah).includes(q) ||
        String(r.no_rumah).includes(q) ||
        r.nama.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === "no_rumah") cmp = a.no_rumah - b.no_rumah;
      else if (sortField === "rt") cmp = a.rt - b.rt || a.no_rumah - b.no_rumah;
      else cmp = a.nama.localeCompare(b.nama, "id");
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [rumahList, searchQuery, rtFilter, sortField, sortAsc]);

  function resetFormModes() {
    setPickMode("none");
    setEditingRumahId(null);
    setEditingFasumId(null);
    setEditingLayer(null);
    setDraftCoords(null);
    setFormNoRumah("");
    setFormNama("");
    setFormRt("1");
    setFormFasumJenis("");
    setFormFasumNama("");
  }

  function startEditLayer(kode: LapisanKode, scope = "shared") {
    resetFormModes();
    setActiveTab(kode === "jalan" ? "jalan" : "batas");
    setEditingLayer(kode);
    setRtEditScope(scope);
    const labelMap: Record<LapisanKode, string> = {
      jalan: "Jaringan Jalan (batas RT & pin rumah dinonaktifkan agar tidak terganggu)",
      batas_rt:
        scope === "shared"
          ? "Batas RT Mode Bersinggungan (titik batas yang menempel ikut bergeser bersama)"
          : `Batas ${scope} (Mode Individual)`,
      batas_luar: "Batas Luar",
    };
    setFeedback({
      ok: true,
      text: `Mode edit ${labelMap[kode]} aktif. Gunakan toolbar di kiri atas peta, lalu klik Simpan.`,
    });
  }

  function handleSaveEditedLayer() {
    if (!editingLayer || !layerExporterRef.current) return;
    const exported = layerExporterRef.current();
    if (!exported || exported.features.length === 0) {
      setFeedback({
        ok: false,
        text: "Lapisan tidak boleh kosong. Minimal harus ada 1 fitur.",
      });
      return;
    }

    const targetKode = editingLayer;
    startTransition(async () => {
      const res = await updateLapisanAction(targetKode, exported);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setLapisanMap((prev) => ({ ...prev, [targetKode]: exported }));
        setEditingLayer(null);
      }
    });
  }

  function startAddRumah() {
    resetFormModes();
    setActiveTab("rumah");
    setPickMode("rumah");
    const nextNo =
      rumahList.length > 0
        ? Math.max(...rumahList.map((r) => r.no_rumah)) + 1
        : 1;
    setFormNoRumah(String(nextNo));
    setFeedback({
      ok: true,
      text: "Klik lokasi rumah baru pada peta, lalu isi form di bawah.",
    });
  }

  function startEditRumah(r: RumahAdmin) {
    resetFormModes();
    setActiveTab("rumah");
    setEditingRumahId(r.id);
    setSelectedRumahId(r.id);
    setFormNoRumah(String(r.no_rumah));
    setFormNama(r.nama);
    setFormRt(String(r.rt));
    setDraftCoords({ lat: r.lat, lng: r.lng });
    setFeedback({
      ok: true,
      text: `Mode edit Rumah No. ${formatNoRumah(r.no_rumah)}. Anda dapat menggeser pin merah di peta untuk mengubah lokasi.`,
    });
  }

  function startAddFasum() {
    resetFormModes();
    setActiveTab("fasum");
    setPickMode("fasum");
    setFeedback({
      ok: true,
      text: "Klik lokasi fasilitas umum baru pada peta, lalu isi form.",
    });
  }

  function startEditFasum(f: Fasum) {
    resetFormModes();
    setActiveTab("fasum");
    setEditingFasumId(f.id);
    setSelectedFasumId(f.id);
    setFormFasumJenis(f.jenis);
    setFormFasumNama(f.nama ?? "");
    setDraftCoords({ lat: f.lat, lng: f.lng });
    setFeedback({
      ok: true,
      text: `Mode edit fasum "${f.jenis}". Geser pin di peta untuk memindahkan lokasi.`,
    });
  }

  function handleSaveRumah(e: React.FormEvent) {
    e.preventDefault();
    if (!draftCoords) {
      setFeedback({
        ok: false,
        text: "Pilih titik lokasi di peta terlebih dahulu.",
      });
      return;
    }

    const noRumahNum = Number.parseInt(formNoRumah, 10);
    const rtNum = Number.parseInt(formRt, 10);

    startTransition(async () => {
      const res =
        editingRumahId !== null
          ? await updateRumahAction({
              id: editingRumahId,
              no_rumah: noRumahNum,
              nama: formNama,
              rt: rtNum,
              lat: draftCoords.lat,
              lng: draftCoords.lng,
            })
          : await createRumahAction({
              no_rumah: noRumahNum,
              nama: formNama,
              rt: rtNum,
              lat: draftCoords.lat,
              lng: draftCoords.lng,
            });

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.data) {
        const saved = res.data as RumahAdmin;
        setRumahList((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          return exists
            ? prev.map((item) => (item.id === saved.id ? saved : item))
            : [...prev, saved];
        });
        setSelectedRumahId(saved.id);
        resetFormModes();
      }
    });
  }

  function handleSaveFasum(e: React.FormEvent) {
    e.preventDefault();
    if (!draftCoords) {
      setFeedback({
        ok: false,
        text: "Pilih titik lokasi fasum di peta terlebih dahulu.",
      });
      return;
    }

    startTransition(async () => {
      const res =
        editingFasumId !== null
          ? await updateFasumAction({
              id: editingFasumId,
              jenis: formFasumJenis,
              nama: formFasumNama || null,
              lat: draftCoords.lat,
              lng: draftCoords.lng,
            })
          : await createFasumAction({
              jenis: formFasumJenis,
              nama: formFasumNama || null,
              lat: draftCoords.lat,
              lng: draftCoords.lng,
            });

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.data) {
        const saved = res.data as Fasum;
        setFasumList((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          return exists
            ? prev.map((item) => (item.id === saved.id ? saved : item))
            : [...prev, saved];
        });
        setSelectedFasumId(saved.id);
        resetFormModes();
      }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      if (target.type === "rumah") {
        const res = await deleteRumahAction(target.item.id);
        setFeedback({ ok: res.ok, text: res.message });
        if (res.ok) {
          setRumahList((prev) => prev.filter((r) => r.id !== target.item.id));
          if (editingRumahId === target.item.id) resetFormModes();
        }
      } else {
        const res = await deleteFasumAction(target.item.id);
        setFeedback({ ok: res.ok, text: res.message });
        if (res.ok) {
          setFasumList((prev) => prev.filter((f) => f.id !== target.item.id));
          if (editingFasumId === target.item.id) resetFormModes();
        }
      }
      setDeleteTarget(null);
    });
  }

  async function handleUploadGeoJSON(
    e: React.ChangeEvent<HTMLInputElement>,
    overrideKode?: LapisanKode
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const targetKode = overrideKode ?? (uploadKode === "jalan" ? "batas_rt" : uploadKode);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as GeoJSONData;
      startTransition(async () => {
        const res = await updateLapisanAction(targetKode, parsed);
        setFeedback({ ok: res.ok, text: res.message });
        if (res.ok) {
          setLapisanMap((prev) => ({ ...prev, [targetKode]: parsed }));
        }
      });
    } catch {
      setFeedback({
        ok: false,
        text: "File GeoJSON tidak dapat dibaca. Pastikan format JSON valid.",
      });
    }
  }

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  function downloadFile(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    const sorted = [...rumahList].sort((a, b) => a.no_rumah - b.no_rumah);
    const escapeCsv = (val: string | number) => {
      const str = String(val);
      return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const header = "no_rumah,no_rumah_3digit,nama,rt,lat,lng,updated_at";
    const rows = sorted.map((r) =>
      [
        r.no_rumah,
        formatNoRumah(r.no_rumah),
        escapeCsv(r.nama),
        `RT 00${r.rt}`,
        r.lat,
        r.lng,
        escapeCsv(r.updated_at),
      ].join(",")
    );
    const bom = "\uFEFF";
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadFile(
      bom + [header, ...rows].join("\r\n"),
      `cadangan-rumah-trosari1-${dateStr}.csv`,
      "text/csv;charset=utf-8;"
    );
  }

  function handleExportGeoJSON() {
    const sorted = [...rumahList].sort((a, b) => a.no_rumah - b.no_rumah);
    const fc = {
      type: "FeatureCollection",
      features: sorted.map((r) => ({
        type: "Feature",
        properties: {
          no_rumah: r.no_rumah,
          no_rumah_3digit: formatNoRumah(r.no_rumah),
          nama: r.nama,
          rt: r.rt,
          updated_at: r.updated_at,
        },
        geometry: {
          type: "Point",
          coordinates: [r.lng, r.lat],
        },
      })),
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadFile(
      JSON.stringify(fc, null, 2),
      `cadangan-rumah-trosari1-${dateStr}.geojson`,
      "application/geo+json;charset=utf-8;"
    );
  }

  const showRumahForm = pickMode === "rumah" || editingRumahId !== null;
  const showFasumForm = pickMode === "fasum" || editingFasumId !== null;

  return (
    <div className="min-h-dvh flex flex-col bg-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900">
              Admin Peta Trosari 1
            </h1>
            <p className="text-xs text-slate-500">{userEmail}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            compact
            title="Panduan Editor Peta Admin"
            items={[
              {
                label: "Tambah Rumah / Fasum",
                desc: "Klik tombol Tambah Rumah (atau Tambah Fasum), klik titik lokasi baru di peta, lalu isi form dan Simpan.",
              },
              {
                label: "Ubah & Geser Titik",
                desc: "Klik Ubah pada data rumah/fasum, lalu geser pin merah langsung di peta untuk memindahkan koordinat, kemudian klik Simpan.",
              },
              {
                label: "Legenda Nomor → Pemilik",
                desc: "Klik nomor atau nama di panel legenda (kanan di desktop, bawah di HP) untuk langsung zoom ke rumah tersebut.",
              },
              {
                label: "Tab Edit Jalan",
                desc: "Menyembunyikan batas RT dan pin rumah agar Anda fokus merapikan garis jalan (geser titik, tambah garis, atau hapus segmen).",
              },
              {
                label: "Tab Edit Batas",
                desc: "Mode Bersinggungan menggeser titik perbatasan antar-RT secara bersamaan; mode Individual hanya mengedit 1 RT pilihan Anda.",
              },
            ]}
          />
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Lihat Peta Publik
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </form>
        </div>
      </header>

      {/* Banner notifikasi */}
      {feedback ? (
        <div
          className={`px-4 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 ${
            feedback.ok
              ? "bg-emerald-50 text-emerald-800 border-b border-emerald-200"
              : "bg-red-50 text-red-800 border-b border-red-200"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Peta + Legenda (kanan di desktop, bawah di HP) */}
      <section className="flex flex-col lg:flex-row border-b border-slate-200 bg-white">
        <div className="h-[52vh] lg:h-[58vh] flex-1 relative">
          <div className="absolute top-3 right-3 z-1000 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-white/95 border border-slate-300 shadow-sm p-0.5">
              {(["halus", "sedang", "cepat"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setZoomSensitivity(mode)}
                  title={`Sensitivitas zoom: ${ZOOM_SENSITIVITY_CONFIG[mode].label}`}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    zoomSensitivity === mode
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {ZOOM_SENSITIVITY_CONFIG[mode].label}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg bg-white/95 border border-slate-300 shadow-sm p-0.5">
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
            </div>
          </div>
          <AdminMap
            rumahList={filteredRumah}
            fasumList={fasumList}
            lapisanMap={lapisanMap}
            basemap={basemap}
            zoomSensitivity={zoomSensitivity}
            selectedRumahId={selectedRumahId}
            selectedFasumId={selectedFasumId}
            editingRumahId={editingRumahId}
            editingFasumId={editingFasumId}
            editingLayer={editingLayer}
            rtEditScope={rtEditScope}
            rtFilter={rtFilter}
            pickMode={pickMode}
            draftCoords={draftCoords}
            onPickLocation={(lat, lng) => setDraftCoords({ lat, lng })}
            onSelectRumah={(r) => setSelectedRumahId(r.id)}
            onSelectFasum={(f) => setSelectedFasumId(f.id)}
            onRegisterLayerExporter={registerLayerExporter}
          />
        </div>

        {/* Legenda Nomor -> Nama Pemilik */}
        <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50 flex flex-col max-h-72 lg:max-h-[58vh]">
          <div className="px-3 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Legenda Nomor &rarr; Pemilik ({filteredRumah.length})
            </h2>
          </div>
          <div className="overflow-y-auto divide-y divide-slate-200/70">
            {filteredRumah.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRumahId(r.id)}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-blue-50 ${
                  selectedRumahId === r.id ? "bg-blue-50" : ""
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold text-white ${
                      RT_BG_CLASSES[r.rt] ?? "bg-slate-600"
                    }`}
                  >
                    {formatNoRumah(r.no_rumah)}
                  </span>
                  <span className="truncate font-medium text-slate-800">
                    {r.nama}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">
                  RT {r.rt}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </section>

      {/* Form Tambah / Edit Rumah */}
      {showRumahForm ? (
        <section className="mx-4 mt-4 rounded-xl bg-white border border-blue-200 shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingRumahId !== null
                ? `Ubah Rumah No. ${formatNoRumah(Number(formNoRumah) || 0)}`
                : "Tambah Rumah Baru"}
            </h2>
            <button
              type="button"
              onClick={resetFormModes}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Batal
            </button>
          </div>
          <form
            onSubmit={handleSaveRumah}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                No. Rumah
              </label>
              <input
                type="number"
                min={1}
                required
                value={formNoRumah}
                onChange={(e) => setFormNoRumah(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Pemilik
              </label>
              <input
                type="text"
                required
                value={formNama}
                onChange={(e) => setFormNama(e.target.value)}
                placeholder="Nama warga"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                RT
              </label>
              <select
                value={formRt}
                onChange={(e) => setFormRt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="1">RT 001</option>
                <option value="2">RT 002</option>
                <option value="3">RT 003</option>
                <option value="4">RT 004</option>
              </select>
            </div>
            <div className="text-xs text-slate-600">
              <span className="block font-medium text-slate-700 mb-1">
                Koordinat (klik/geser peta)
              </span>
              <span className="block py-2 px-2 rounded bg-slate-100 font-mono truncate">
                {draftCoords
                  ? `${draftCoords.lat.toFixed(6)}, ${draftCoords.lng.toFixed(6)}`
                  : "Belum dipilih"}
              </span>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isPending ? "Menyimpan..." : "Simpan"}
            </button>
          </form>
        </section>
      ) : null}

      {/* Form Tambah / Edit Fasum */}
      {showFasumForm ? (
        <section className="mx-4 mt-4 rounded-xl bg-white border border-amber-200 shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              {editingFasumId !== null
                ? "Ubah Fasilitas Umum"
                : "Tambah Fasilitas Umum Baru"}
            </h2>
            <button
              type="button"
              onClick={resetFormModes}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Batal
            </button>
          </div>
          <form
            onSubmit={handleSaveFasum}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jenis Fasum
              </label>
              <input
                type="text"
                required
                value={formFasumJenis}
                onChange={(e) => setFormFasumJenis(e.target.value)}
                placeholder="Contoh: masjid, poskamling"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama (Opsional)
              </label>
              <input
                type="text"
                value={formFasumNama}
                onChange={(e) => setFormFasumNama(e.target.value)}
                placeholder="Contoh: Masjid Al-Ikhlas"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="text-xs text-slate-600">
              <span className="block font-medium text-slate-700 mb-1">
                Koordinat
              </span>
              <span className="block py-2 px-2 rounded bg-slate-100 font-mono truncate">
                {draftCoords
                  ? `${draftCoords.lat.toFixed(6)}, ${draftCoords.lng.toFixed(6)}`
                  : "Belum dipilih"}
              </span>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isPending ? "Menyimpan..." : "Simpan"}
            </button>
          </form>
        </section>
      ) : null}

      {/* Tabs & Manajemen Tabel */}
      <section className="p-4 flex-1 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-lg bg-white border border-slate-200 p-1">
            {(
              [
                { id: "rumah", label: `Data Rumah (${rumahList.length})` },
                { id: "fasum", label: `Fasum (${fasumList.length})` },
                { id: "jalan", label: "Edit Jalan" },
                { id: "batas", label: "Edit Batas" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (editingLayer) resetFormModes();
                  setActiveTab(tab.id);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  activeTab === tab.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingLayer ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveEditedLayer}
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-medium text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {isPending ? "Menyimpan..." : `Simpan ${editingLayer}`}
                </button>
                <button
                  type="button"
                  onClick={resetFormModes}
                  disabled={isPending}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal Edit
                </button>
              </>
            ) : null}

            {activeTab === "rumah" ? (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Ekspor CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportGeoJSON}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Ekspor GeoJSON
                </button>
                <button
                  type="button"
                  onClick={startAddRumah}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Rumah
                </button>
              </>
            ) : activeTab === "fasum" ? (
              <button
                type="button"
                onClick={startAddFasum}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white hover:bg-amber-700"
              >
                <Plus className="h-4 w-4" />
                Tambah Fasum
              </button>
            ) : null}
          </div>
        </div>

        {/* Tab Rumah */}
        {activeTab === "rumah" ? (
          <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-3 border-b border-slate-200 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-48">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nomor atau nama warga..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-sm"
                />
              </div>
              <select
                value={rtFilter}
                onChange={(e) =>
                  setRtFilter(
                    e.target.value === "semua" ? "semua" : Number(e.target.value)
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                <option value="semua">Semua RT</option>
                <option value="1">RT 001</option>
                <option value="2">RT 002</option>
                <option value="3">RT 003</option>
                <option value="4">RT 004</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("no_rumah")}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-800"
                      >
                        No. <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("nama")}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-800"
                      >
                        Nama Pemilik <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSort("rt")}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-800"
                      >
                        RT <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5 hidden md:table-cell">Koordinat</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRumah.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRumahId(r.id)}
                      className={`cursor-pointer hover:bg-slate-50 ${
                        selectedRumahId === r.id ? "bg-blue-50/70" : ""
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                        {formatNoRumah(r.no_rumah)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800">{r.nama}</td>
                      <td className="px-4 py-2.5 text-slate-600">RT 00{r.rt}</td>
                      <td className="px-4 py-2.5 text-xs font-mono text-slate-500 hidden md:table-cell">
                        {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
                      </td>
                      <td
                        className="px-4 py-2.5 text-right space-x-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => startEditRumah(r)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3 w-3" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: "rumah", item: r })}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRumah.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-xs text-slate-500"
                      >
                        Tidak ada data rumah yang cocok.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Tab Fasum */}
        {activeTab === "fasum" ? (
          <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5">Nama</th>
                  <th className="px-4 py-2.5 hidden sm:table-cell">Koordinat</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fasumList.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelectedFasumId(f.id)}
                    className={`cursor-pointer hover:bg-slate-50 ${
                      selectedFasumId === f.id ? "bg-amber-50/70" : ""
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium capitalize text-slate-900">
                      {f.jenis}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {f.nama ?? <span className="text-slate-400 italic">-</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-500 hidden sm:table-cell">
                      {f.lat.toFixed(5)}, {f.lng.toFixed(5)}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right space-x-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => startEditFasum(f)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: "fasum", item: f })}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {/* Tab Edit Jalan (Terpisah) */}
        {activeTab === "jalan" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-orange-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Edit Jaringan Jalan di Peta
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Rapikan garis jalan langsung dari browser. Saat mode ini aktif,
                batas RT dan pin rumah disembunyikan agar Anda fokus mengedit
                jalan saja.
              </p>

              {editingLayer === "jalan" ? (
                <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 space-y-3">
                  <p className="text-xs font-medium text-orange-900">
                    Mode edit jalan aktif. Gunakan toolbar di kiri atas peta untuk
                    menggeser titik, menggambar garis baru, atau menghapus segmen.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveEditedLayer}
                      disabled={isPending}
                      className="rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-orange-700 disabled:opacity-50"
                    >
                      {isPending ? "Menyimpan..." : "Simpan Perubahan Jalan"}
                    </button>
                    <button
                      type="button"
                      onClick={resetFormModes}
                      disabled={isPending}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startEditLayer("jalan")}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-medium text-white hover:bg-orange-700"
                >
                  Mulai Edit Jalan di Peta
                </button>
              )}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Atau Unggah File jalan.geojson Baru
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Jika Anda memperbarui jaringan jalan dari QGIS, unggah file
                GeoJSON (LineString / MultiLineString) di sini.
              </p>
              <label className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
                <Upload className="h-4 w-4" />
                {isPending ? "Mengunggah..." : "Unggah jalan.geojson"}
                <input
                  type="file"
                  accept=".geojson,.json,application/geo+json,application/json"
                  onChange={(e) => {
                    void handleUploadGeoJSON(e, "jalan");
                  }}
                  disabled={isPending}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        ) : null}

        {/* Tab Edit Batas Wilayah (Terpisah) */}
        {activeTab === "batas" ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Edit Batas RT &amp; Batas Luar di Peta
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Pilih mode <strong>Bersinggungan</strong> agar titik perbatasan
                antar-RT ikut bergeser bersama, atau pilih{" "}
                <strong>Individual</strong> untuk mengedit satu RT saja.
              </p>

              {editingLayer === "batas_rt" || editingLayer === "batas_luar" ? (
                <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 space-y-3">
                  <p className="text-xs font-medium text-blue-900">
                    Sedang mengedit:{" "}
                    <span className="font-bold uppercase">{editingLayer}</span>
                    {editingLayer === "batas_rt" ? (
                      <span className="ml-1 font-normal">
                        ({rtEditScope === "shared" ? "Bersinggungan" : `Individual: ${rtEditScope}`})
                      </span>
                    ) : null}
                  </p>
                  {editingLayer === "batas_rt" ? (
                    <div>
                      <label className="block text-[11px] font-medium text-blue-900 mb-1">
                        Mode Edit Batas RT:
                      </label>
                      <select
                        value={rtEditScope}
                        onChange={(e) => setRtEditScope(e.target.value)}
                        className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="shared">
                          Semua RT (Bersinggungan / ikut bergeser bersama)
                        </option>
                        {rtPolygonOptions.map((rtName) => (
                          <option key={rtName} value={rtName}>
                            Individual: {rtName} saja
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveEditedLayer}
                      disabled={isPending}
                      className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isPending ? "Menyimpan..." : "Simpan Perubahan Batas"}
                    </button>
                    <button
                      type="button"
                      onClick={resetFormModes}
                      disabled={isPending}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => startEditLayer("batas_rt", "shared")}
                      className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Edit Batas RT (Bersinggungan)
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditLayer("batas_luar")}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit Batas Luar
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      Atau edit RT individual:
                    </span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) startEditLayer("batas_rt", e.target.value);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="" disabled>
                        Pilih RT...
                      </option>
                      {rtPolygonOptions.map((rtName) => (
                        <option key={rtName} value={rtName}>
                          {rtName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Atau Unggah File GeoJSON Batas Baru
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Unggah file GeoJSON (Polygon / MultiPolygon, EPSG:4326) dari
                QGIS untuk mengganti lapisan batas RT atau batas luar.
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Pilih Lapisan Batas
                  </label>
                  <select
                    value={uploadKode === "jalan" ? "batas_rt" : uploadKode}
                    onChange={(e) => setUploadKode(e.target.value as LapisanKode)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="batas_rt">Batas RT (Polygon / MultiPolygon)</option>
                    <option value="batas_luar">Batas Luar (Polygon / MultiPolygon)</option>
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
                  <Upload className="h-4 w-4" />
                  {isPending ? "Mengunggah..." : "Pilih File .geojson"}
                  <input
                    type="file"
                    accept=".geojson,.json,application/geo+json,application/json"
                    onChange={handleUploadGeoJSON}
                    disabled={isPending}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Dialog Konfirmasi Hapus */}
      {deleteTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Konfirmasi Hapus
            </h3>
            <p className="text-sm text-slate-600">
              {deleteTarget.type === "rumah"
                ? `Yakin ingin menghapus Rumah No. ${formatNoRumah(deleteTarget.item.no_rumah)} (${deleteTarget.item.nama})?`
                : `Yakin ingin menghapus fasum "${deleteTarget.item.jenis}"${deleteTarget.item.nama ? ` (${deleteTarget.item.nama})` : ""}?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isPending}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isPending}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isPending ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
