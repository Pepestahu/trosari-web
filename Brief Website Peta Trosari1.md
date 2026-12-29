# Website CRUD Peta Padukuhan Trosari 1

Dokumen ini adalah brief untuk coding agent (Antigravity). Baca seluruhnya, buat rencana, lalu kerjakan **per tahap**. Berhenti di akhir tiap tahap dan minta saya mengecek.

## 1. Latar belakang
Peta Padukuhan Trosari 1 (Kalurahan Tepus, Kapanewon Tepus, Kabupaten Gunungkidul) sudah dibuat di QGIS: batas RT 001–004, batas luar, jalan, fasilitas umum, dan penomoran 88 rumah (nomor + nama). Sekarang akan dijadikan website peta interaktif dengan CRUD.

## 2. Batasan wajib
- Biaya Rp0: Vercel Hobby (hanya untuk non-komersial) + Supabase Free. Tanpa layanan berbayar, tanpa API yang butuh kartu kredit, tanpa domain berbayar.
- Seluruh antarmuka berbahasa Indonesia dan nyaman dipakai di HP.
- Nama warga **tidak boleh** bisa diakses publik, baik di tampilan maupun lewat API.
- Data warga (folder `data/`) dan file `.env*` **tidak boleh** di-commit ke Git. Masukkan ke `.gitignore` sebelum commit pertama.
- Jangan memakai tile Google (`mt1.google.com`) seperti di proyek QGIS.

## 3. Teknologi
- Next.js (App Router, versi stabil terbaru) + TypeScript + Tailwind CSS
- Supabase: Postgres, Auth (email + password), Row Level Security, dengan `@supabase/ssr`
- Leaflet + react-leaflet (komponen peta dimuat di sisi klien saja)
- Basemap OpenStreetMap, atribusi "© OpenStreetMap contributors" wajib tampil
- Tanpa PostGIS: titik disimpan sebagai lat/lng, poligon dan garis sebagai GeoJSON (jsonb)

Cek dokumentasi terbaru Next.js dan Supabase sebelum menulis kode (contoh: Next.js 16 memakai `proxy.ts`, bukan `middleware.ts`).

## 4. Data sumber (folder `data/`, semua GeoJSON EPSG:4326)
| File | Geometri | Kolom asal |
|---|---|---|
| `rumah.geojson` | Point | `no_rumah`, `Daftar_Rumah_Trosari1_3digit-v2_nama`, `Daftar_Rumah_Trosari1_3digit-v2_RT` |
| `batas_rt.geojson` | Polygon | `id`, `RT`, `area_m2` |
| `batas_luar.geojson` | Polygon | `id`, `RT`, `area_m2` |
| `jalan.geojson` | LineString | `full_id`, `osm_id`, `highway`, dll |
| `fasum.geojson` | Point | `jenis`, `nama` |

Periksa isi file yang sebenarnya dulu (nama kolom, tipe, format nilai RT). Jika berbeda dari tabel ini, laporkan; jangan menebak atau mengarang data.

## 5. Skema database
Simpan sebagai `supabase/schema.sql`. Saya akan menjalankannya di SQL Editor Supabase. Jangan longgarkan aturan aksesnya.

```sql
create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;

create table public.rumah (
  id bigint generated always as identity primary key,
  no_rumah integer not null unique check (no_rumah > 0),
  nama text not null,
  rt smallint not null check (rt between 1 and 4),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

create table public.fasum (
  id bigint generated always as identity primary key,
  jenis text not null,
  nama text,
  lat double precision not null,
  lng double precision not null
);

create table public.lapisan (
  kode text primary key check (kode in ('batas_rt','batas_luar','jalan')),
  geojson jsonb not null,
  updated_at timestamptz not null default now()
);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger rumah_updated before update on public.rumah
  for each row execute function public.set_updated_at();
create trigger lapisan_updated before update on public.lapisan
  for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;
alter table public.rumah enable row level security;
alter table public.fasum enable row level security;
alter table public.lapisan enable row level security;

create policy rumah_admin on public.rumah for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy fasum_baca on public.fasum for select to anon, authenticated using (true);
create policy fasum_admin on public.fasum for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy lapisan_baca on public.lapisan for select to anon, authenticated using (true);
create policy lapisan_admin on public.lapisan for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- View publik TANPA nama. Sengaja tidak memakai security_invoker.
create view public.rumah_publik as
  select id, no_rumah, rt, lat, lng from public.rumah;

revoke all on public.admin_users, public.rumah, public.fasum,
  public.lapisan, public.rumah_publik from anon, authenticated;
grant select on public.rumah_publik, public.fasum, public.lapisan to anon, authenticated;
grant select, insert, update, delete on public.rumah, public.fasum, public.lapisan to authenticated;
grant all on public.admin_users, public.rumah, public.fasum,
  public.lapisan, public.rumah_publik to service_role;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
```

Catatan: view `rumah_publik` memang berjalan dengan hak pemiliknya agar publik bisa melihat nomor tanpa nama. Peringatan "security definer view" dari Supabase untuk view ini sudah diperhitungkan. Jangan beri akses selain `select`.

## 6. Fitur

### Halaman publik `/`
- Peta: batas luar, batas RT (warna berbeda + label), jalan, fasum, titik rumah berlabel nomor 3 digit (`001`)
- Data rumah diambil dari `rumah_publik` (tanpa nama)
- Toggle layer, filter per RT, cari nomor rumah lalu zoom ke titiknya
- Ringkasan jumlah rumah per RT

### Login `/login`
- Email + password. Tidak ada halaman daftar.

### Admin `/admin` (hanya pengguna di tabel `admin_users`)
- Tabel rumah: cari nomor/nama, filter RT, urutkan
- **Tambah:** klik peta untuk menentukan titik, lalu isi nomor, nama, RT
- **Lihat:** legenda nomor → nama pemilik di sisi kanan peta (di HP pindah ke bawah)
- **Ubah:** form edit; titik bisa digeser di peta lalu disimpan
- **Hapus:** wajib ada dialog konfirmasi
- CRUD fasum dengan pola yang sama
- Batas RT, batas luar, dan jalan: ganti dengan mengunggah file GeoJSON baru (divalidasi dulu), bukan digambar di web
- Tombol ekspor rumah ke CSV dan GeoJSON (cadangan, karena Supabase Free tidak menyediakan backup otomatis)

### Validasi
- Nomor rumah unik; tampilkan pesan yang jelas jika bentrok
- Semua operasi tulis divalidasi di server dan tetap dilindungi RLS

## 7. Variabel lingkungan
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=      # hanya untuk script seed di komputer lokal, jangan di-deploy
CRON_SECRET=
```
Sediakan `.env.example`. Secret key tidak boleh berawalan `NEXT_PUBLIC_` atau masuk ke kode browser.

## 8. Script seed
`scripts/seed.ts` (`npm run seed`): membaca `data/`, lalu mengisi `rumah`, `fasum`, `lapisan` memakai secret key.
- Aman dijalankan ulang, tetapi **jangan menimpa** data rumah yang sudah diedit di web kecuali diberi opsi `--timpa`
- Laporkan jumlah data, nomor ganda, nama kosong, dan RT tidak valid (target: 88 rumah)

## 9. Agar Supabase tidak dijeda
Project Supabase Free dijeda setelah sekitar 1 minggu tanpa aktivitas. Buat route `/api/ping` yang melakukan query ringan, lindungi dengan `CRON_SECRET`, dan jadwalkan 1x sehari lewat `vercel.json` (Vercel Cron).

## 10. Tahapan
1. Setup proyek, `.gitignore`, `.env.example`, koneksi Supabase
2. `schema.sql` dan script seed
3. Peta publik
4. Login dan CRUD admin
5. Ekspor, cron, README (cara menjalankan dan deploy)
6. Uji, lalu deploy ke Vercel

## 11. Kriteria selesai
- [ ] `npm run build` lulus tanpa error
- [ ] 88 rumah tampil di posisi yang benar (atau selisihnya dijelaskan)
- [ ] Tanpa login: select ke tabel `rumah` ditolak, `rumah_publik` tidak memuat nama, insert/update/delete ditolak
- [ ] Akun yang bukan admin tidak bisa membaca atau mengubah data rumah
- [ ] Tambah, ubah, hapus oleh admin berhasil dan bertahan setelah halaman dimuat ulang
- [ ] Tidak ada secret key atau data warga di repository
