import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  FileSpreadsheet,
  Hash,
  Map,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { getAdminContext } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export default async function AdminPanduanPage() {
  const { isAdmin } = await getAdminContext();
  if (!isAdmin) {
    redirect("/admin");
  }

  const sections = [
    {
      title: "1. Peta Publik (Halaman Utama /)",
      icon: BookOpen,
      color: "bg-slate-900 text-white",
      steps: [
        "Pengunjung dapat mencari rumah berdasarkan nomor (misal 012) atau nama pemilik di kolom pencarian.",
        "Filter RT (RT 001–004) otomatis melakukan zoom ke area RT tersebut dan meredupkan warna RT lain.",
        "Pemilih Fasilitas Umum otomatis zoom ke titik fasum, dan tombol Sebelumnya / Berikutnya memudahkan menggeser lokasi (misal Bak Umum 1 s.d. 6).",
        "Saat titik rumah diklik, muncul identitas pemilik beserta preview plakat dan tombol Unduh Plakat PDF (A4, ukuran cetak tetap 20 × 9 cm).",
      ],
    },
    {
      title: "2. Edit & Ubah Peta (/admin/peta)",
      icon: Map,
      color: "bg-blue-600 text-white",
      steps: [
        "Tambah Rumah / Fasum: klik tombol Tambah Rumah (atau Tambah Fasum), klik lokasi di peta, lalu isi nomor, nama, dan RT.",
        "Ubah & Geser Titik: klik Ubah pada baris rumah/fasum, lalu geser pin berwarna merah langsung di peta dan klik Simpan.",
        "Hapus Data: klik Hapus dan konfirmasi pada dialog yang muncul.",
        "Tab Edit Jalan: batas RT dan pin rumah disembunyikan agar Anda fokus menggeser titik jalan, menambah garis baru, atau menghapus segmen yang berantakan.",
        "Tab Edit Batas: pilih mode Bersinggungan (titik perbatasan antar-RT ikut bergeser bersama) atau mode Individual (edit 1 RT saja). Bisa juga unggah file .geojson baru dari QGIS.",
      ],
    },
    {
      title: "3. Cek Data & Cadangan (/admin/data)",
      icon: FileSpreadsheet,
      color: "bg-slate-800 text-white",
      steps: [
        "Gunakan kotak cari, filter RT, dan klik judul kolom untuk mengurutkan data rumah.",
        "Klik Ubah untuk mengganti nomor, nama pemilik, atau RT tanpa membuka peta.",
        "Gunakan tombol Ekspor CSV atau Ekspor GeoJSON secara berkala sebagai cadangan data warga.",
        "Untuk menambah rumah baru, klik Tambah Rumah (di Peta) agar Anda langsung memilih koordinatnya di peta.",
      ],
    },
    {
      title: "4. Cetak Poster Peta PDF (/admin/cetak)",
      icon: Printer,
      color: "bg-amber-600 text-white",
      steps: [
        "Atur basemap (Satelit atau Peta OSM), Sensitivitas Zoom (Halus/Sedang/Cepat), dan gaya penanda (Ikon + Nomor dengan Anti Tumpang Tindih).",
        "Pilih ukuran kertas PDF (A3, A4, A2, F4, atau Custom dalam mm).",
        "Klik Unduh PDF untuk langsung mengunduh poster lengkap dengan header, peta, daftar pemilik per RT, dan legenda.",
      ],
    },
    {
      title: "5. Cetak Plat Penomoran Rumah (/admin/cetak-nomor)",
      icon: Hash,
      color: "bg-emerald-700 text-white",
      steps: [
        "Ukuran plat standar adalah 20 × 9 cm dengan aspek rasio terkunci (ubah lebar, tinggi otomatis menyesuaikan).",
        "Pilih ukuran kertas cetak (A3+ 47×31 cm, A3, A4, atau Custom dalam cm) dan atur jarak antar plat.",
        "Gunakan sumber Database (bisa filter per RT atau nomor tertentu saja) atau mode Tempel Teks dari Excel/Sheets.",
        "Klik Unduh PDF untuk menghasilkan file PDF multi-halaman beresolusi 300 dpi.",
      ],
    },
    {
      title: "6. Keamanan & Pemeliharaan Gratis (Rp0)",
      icon: ShieldCheck,
      color: "bg-indigo-600 text-white",
      steps: [
        "Semua perubahan data dilindungi autentikasi Supabase dan Row Level Security (hanya akun di tabel admin_users yang bisa mengubah data).",
        "Cron job /api/ping di Vercel berjalan otomatis setiap hari agar project Supabase Free tidak dijeda karena tidak aktif.",
        "Di setiap menu tersedia tombol Panduan di bagian atas untuk melihat penjelasan ringkas fitur pada halaman tersebut.",
      ],
    },
  ];

  return (
    <div className="min-h-dvh bg-slate-100">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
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
              Tutorial Penggunaan Website Trosari 1
            </h1>
            <p className="text-xs text-slate-500">
              Panduan lengkap untuk admin &amp; pengelolaan data peta
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.title}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${sec.color}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">{sec.title}</h2>
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                {sec.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>
          );
        })}
      </main>
    </div>
  );
}
