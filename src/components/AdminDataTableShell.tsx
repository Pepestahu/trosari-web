"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Download,
  Edit3,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { deleteRumahAction, updateRumahAction } from "@/app/admin/actions";
import HelpButton from "@/components/HelpButton";
import { type RumahAdmin, RT_BG_CLASSES, formatNoRumah } from "@/types/peta";

interface AdminDataTableShellProps {
  initialRumah: RumahAdmin[];
}

type SortField = "no_rumah" | "nama" | "rt" | "updated_at";

export default function AdminDataTableShell({
  initialRumah,
}: AdminDataTableShellProps) {
  const [rumahList, setRumahList] = useState<RumahAdmin[]>(initialRumah);
  const [searchQuery, setSearchQuery] = useState("");
  const [rtFilter, setRtFilter] = useState<number | "semua">("semua");
  const [sortField, setSortField] = useState<SortField>("no_rumah");
  const [sortAsc, setSortAsc] = useState(true);

  const [editingItem, setEditingItem] = useState<RumahAdmin | null>(null);
  const [formNoRumah, setFormNoRumah] = useState("");
  const [formNama, setFormNama] = useState("");
  const [formRt, setFormRt] = useState("1");

  const [deleteTarget, setDeleteTarget] = useState<RumahAdmin | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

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
      else if (sortField === "updated_at")
        cmp = a.updated_at.localeCompare(b.updated_at);
      else cmp = a.nama.localeCompare(b.nama, "id");
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [rumahList, searchQuery, rtFilter, sortField, sortAsc]);

  function toggleSort(field: SortField) {
    if (sortField === field) setSortAsc((v) => !v);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  function startEdit(r: RumahAdmin) {
    setEditingItem(r);
    setFormNoRumah(String(r.no_rumah));
    setFormNama(r.nama);
    setFormRt(String(r.rt));
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    const item = editingItem;

    startTransition(async () => {
      const res = await updateRumahAction({
        id: item.id,
        no_rumah: Number.parseInt(formNoRumah, 10),
        nama: formNama,
        rt: Number.parseInt(formRt, 10),
        lat: item.lat,
        lng: item.lng,
      });

      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok && res.data) {
        const saved = res.data as RumahAdmin;
        setRumahList((prev) =>
          prev.map((row) => (row.id === saved.id ? saved : row))
        );
        setEditingItem(null);
      }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteRumahAction(target.id);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setRumahList((prev) => prev.filter((r) => r.id !== target.id));
      }
      setDeleteTarget(null);
    });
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
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadFile(
      "\uFEFF" + [header, ...rows].join("\r\n"),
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

  return (
    <div className="min-h-dvh bg-slate-100">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900">
              Data Penomoran Rumah ({rumahList.length})
            </h1>
            <p className="text-xs text-slate-500">
              Cek, ubah data, ekspor cadangan, atau tambah titik baru lewat peta
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            compact
            title="Panduan Data Penomoran Rumah"
            items={[
              {
                label: "Cari, Filter & Urutkan",
                desc: "Gunakan kotak pencarian untuk nomor/nama, filter RT 001–004, dan klik judul kolom untuk mengurutkan.",
              },
              {
                label: "Ubah & Hapus",
                desc: "Klik Ubah untuk mengedit nomor, nama pemilik, atau RT. Klik Peta untuk melihat atau menggeser titiknya di editor peta.",
              },
              {
                label: "Ekspor CSV & GeoJSON",
                desc: "Unduh seluruh data rumah terbaru sebagai cadangan (CSV bisa dibuka di Excel, GeoJSON bisa dibuka di QGIS).",
              },
              {
                label: "Tambah Rumah (di Peta)",
                desc: "Mengarahkan ke /admin/peta dalam mode Tambah Rumah agar Anda langsung memilih titik lokasinya di peta.",
              },
            ]}
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={handleExportGeoJSON}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor GeoJSON
          </button>
          <Link
            href="/admin/peta?tambah=rumah"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Rumah (di Peta)
          </Link>
        </div>
      </header>

      {feedback ? (
        <div
          className={`px-4 sm:px-6 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 ${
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

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-52">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor rumah atau nama warga..."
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
              <option value="semua">Semua RT ({rumahList.length})</option>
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
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-mono text-xs font-bold text-white ${
                          RT_BG_CLASSES[r.rt] ?? "bg-slate-600"
                        }`}
                      >
                        {formatNoRumah(r.no_rumah)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {r.nama}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">RT 00{r.rt}</td>
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-500 hidden md:table-cell">
                      {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                      <Link
                        href={`/admin/peta?rumah=${r.id}`}
                        className="inline-flex items-center gap-1 rounded border border-blue-200 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50"
                      >
                        <MapPin className="h-3 w-3" />
                        Peta
                      </Link>
                      <button
                        type="button"
                        onClick={() => startEdit(r)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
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
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      Tidak ada data rumah yang cocok.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Modal Ubah Data Rumah */}
      {editingItem ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Ubah Rumah No. {formatNoRumah(editingItem.no_rumah)}
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor Rumah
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Pemilik
                </label>
                <input
                  type="text"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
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
              <p className="text-[11px] text-slate-500">
                Untuk menggeser titik koordinat di peta, gunakan menu{" "}
                <Link
                  href={`/admin/peta?rumah=${editingItem.id}`}
                  className="text-blue-600 underline"
                >
                  Edit Peta
                </Link>
                .
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  disabled={isPending}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isPending ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Dialog Konfirmasi Hapus */}
      {deleteTarget ? (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Konfirmasi Hapus
            </h3>
            <p className="text-sm text-slate-600">
              Yakin ingin menghapus Rumah No.{" "}
              <strong>{formatNoRumah(deleteTarget.no_rumah)}</strong> (
              {deleteTarget.nama})?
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
