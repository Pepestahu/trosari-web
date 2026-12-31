import Link from "next/link";
import {
  BookOpen,
  FileSpreadsheet,
  Hash,
  LogOut,
  Map,
  MapPin,
  Printer,
} from "lucide-react";
import HelpButton from "@/components/HelpButton";
import { signOutAction } from "@/app/admin/actions";
import { getAdminContext } from "@/lib/adminAuth";
import { RT_BG_CLASSES } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const { supabase, user, isAdmin } = await getAdminContext();

  if (!isAdmin) {
    return (
      <main className="min-h-dvh flex items-center justify-center bg-slate-100 p-4">
        <div className="max-w-sm w-full rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-center">
          <h1 className="text-lg font-bold text-slate-900">Akses Ditolak</h1>
          <p className="text-sm text-slate-600">
            Akun <span className="font-medium">{user.email}</span> tidak
            terdaftar sebagai admin Padukuhan Trosari 1.
          </p>
          <div className="flex items-center justify-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Ke Peta Publik
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const [rumahRes, fasumRes] = await Promise.all([
    supabase.from("rumah").select("rt"),
    supabase.from("fasum").select("id", { count: "exact", head: true }),
  ]);

  const rtCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const row of rumahRes.data ?? []) {
    const rt = row.rt as number;
    rtCounts[rt] = (rtCounts[rt] ?? 0) + 1;
  }
  const totalRumah = rumahRes.data?.length ?? 0;
  const totalFasum = fasumRes.count ?? 0;

  const menuCards = [
    {
      href: "/admin/peta",
      title: "Edit & Ubah Peta Trosari 1",
      desc: "Tambah atau geser titik rumah & fasum langsung di peta, serta rapikan jaringan jalan dan batas wilayah RT.",
      icon: Map,
      accent: "bg-blue-600 text-white",
      border: "hover:border-blue-400",
    },
    {
      href: "/admin/data",
      title: "Cek Data Penomoran Rumah",
      desc: "Lihat tabel lengkap nomor rumah & pemilik, cari/filter per RT, ubah data, ekspor CSV/GeoJSON, atau tambah titik baru via peta.",
      icon: FileSpreadsheet,
      accent: "bg-slate-900 text-white",
      border: "hover:border-slate-400",
    },
    {
      href: "/admin/cetak",
      title: "Cetak Peta / Banner PDF",
      desc: "Susun dan unduh poster peta Padukuhan Trosari 1 lengkap dengan tabel daftar pemilik rumah dan legenda (A3/A4/Custom).",
      icon: Printer,
      accent: "bg-amber-600 text-white",
      border: "hover:border-amber-400",
    },
    {
      href: "/admin/cetak-nomor",
      title: "Cetak Plat Penomoran Rumah",
      desc: "Buat dan unduh PDF plat nomor rumah hijau-emas (20×9 cm rasio terkunci) disusun ke kertas A3+/A3/A4/Custom.",
      icon: Hash,
      accent: "bg-emerald-700 text-white",
      border: "hover:border-emerald-400",
    },
    {
      href: "/admin/panduan",
      title: "Tutorial Penggunaan Website",
      desc: "Pelajari alur lengkap mengelola titik rumah, merapikan jalan/batas RT, ekspor cadangan data, hingga mencetak PDF.",
      icon: BookOpen,
      accent: "bg-indigo-600 text-white",
      border: "hover:border-indigo-400",
    },
  ];

  return (
    <div className="min-h-dvh bg-slate-100 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900">
              Dashboard Admin Trosari 1
            </h1>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <HelpButton
            compact
            title="Panduan Dashboard Admin"
            items={[
              {
                label: "Edit & Ubah Peta Trosari 1",
                desc: "Membuka editor peta untuk menambah/menggeser/menghapus titik rumah & fasum, serta merapikan garis jalan dan batas RT.",
              },
              {
                label: "Cek Data Penomoran Rumah",
                desc: "Menampilkan tabel lengkap rumah untuk pencarian, edit data, ekspor cadangan CSV/GeoJSON, dan tombol tambah rumah via peta.",
              },
              {
                label: "Cetak Peta / Banner PDF",
                desc: "Menghasilkan file PDF poster peta lengkap dengan daftar pemilik rumah dan legenda.",
              },
              {
                label: "Cetak Plat Penomoran Rumah",
                desc: "Menghasilkan file PDF plat nomor rumah 20×9 cm (rasio terkunci) yang disusun otomatis ke kertas A3+/A3/A4/Custom.",
              },
              {
                label: "Tutorial Penggunaan Website",
                desc: "Halaman panduan langkah demi langkah untuk seluruh fitur admin.",
              },
            ]}
          />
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

      <main className="max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Ringkasan Statistik */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-sm">
            <p className="text-xs text-slate-500">Total Rumah</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {totalRumah}
            </p>
          </div>
          {[1, 2, 3, 4].map((rt) => (
            <div
              key={rt}
              className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-sm"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${RT_BG_CLASSES[rt]}`}
                />
                <p className="text-xs text-slate-500">RT 00{rt}</p>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">
                {rtCounts[rt]}
              </p>
            </div>
          ))}
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-sm">
            <p className="text-xs text-slate-500">Fasilitas Umum</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {totalFasum}
            </p>
          </div>
        </section>

        {/* 4 Menu Utama */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Menu Pengelolaan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {menuCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  className={`group rounded-2xl bg-white border border-slate-200 p-5 shadow-sm transition hover:shadow-md ${card.border} flex items-start gap-4`}
                >
                  <div
                    className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-700">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
