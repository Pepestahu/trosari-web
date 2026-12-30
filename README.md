# Website Peta Padukuhan Trosari 1

Website peta interaktif dan manajemen data rumah, fasilitas umum (fasum), batas wilayah, serta jaringan jalan Padukuhan Trosari 1 (Kalurahan Tepus, Kapanewon Tepus, Kabupaten Gunungkidul).

Dibangun dengan **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Leaflet**, dan **Supabase** (biaya Rp0 menggunakan paket gratis Vercel Hobby non-komersial dan Supabase Free).

## Fitur Utama

- **Peta Publik (`/`):**
  - Menampilkan batas luar, batas RT (warna berbeda + label), jaringan jalan, fasilitas umum, dan titik rumah bernomor 3 digit (`001`) dari view `rumah_publik` (**tanpa nama warga**).
  - Filter per RT (`RT 001`–`RT 004`), cari nomor rumah (zoom ke titik), ringkasan jumlah rumah per RT, serta toggle lapisan peta.
  - Basemap OpenStreetMap dengan atribusi `© OpenStreetMap contributors`.
- **Admin (`/login` & `/admin`):**
  - Login email + kata sandi khusus pengguna yang terdaftar di tabel `public.admin_users`.
  - Legenda nomor rumah → nama pemilik di sisi kanan peta (di bawah peta pada layar HP).
  - CRUD data rumah & fasum: klik peta untuk titik baru, geser pin merah untuk memindahkan lokasi, validasi nomor rumah unik di server & RLS, serta konfirmasi sebelum hapus.
  - Edit jaringan jalan dan batas RT/luar langsung di peta atau unggah file `.geojson` baru.
  - Ekspor cadangan data rumah ke **CSV** dan **GeoJSON**.
- **Anti-Pause Supabase Free:**
  - Endpoint `/api/ping` dilindungi `CRON_SECRET` dan dijadwalkan harian lewat `vercel.json`.

## Menjalankan di Komputer Lokal

1. **Instal dependensi:**
   ```bash
   npm install
   ```

2. **Siapkan variabel lingkungan:**
   Salin `.env.example` menjadi `.env.local` lalu isi:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   SUPABASE_SECRET_KEY=...
   CRON_SECRET=acak-string-rahasia
   ```

3. **Buat skema database di Supabase:**
   - Buka **SQL Editor** di dashboard Supabase.
   - Jalankan seluruh isi file `supabase/schema.sql`.

4. **Isi data awal (seed):**
   Pastikan kelima file GeoJSON (`rumah.geojson`, `batas_rt.geojson`, `batas_luar.geojson`, `jalan.geojson`, `fasum.geojson`) berada di folder `data/`.
   ```bash
   npm run seed
   ```
   *(Gunakan `npm run seed -- --timpa` hanya jika ingin menimpa data yang sudah ada.)*

5. **Buat akun admin:**
   - Di Supabase **Authentication → Users**, buat 1 akun (email + password) dengan status *Auto Confirm*.
   - Jalankan di SQL Editor:
     ```sql
     insert into public.admin_users (user_id) values ('UUID-USER-ADMIN');
     ```

6. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` (peta publik) dan `http://localhost:3000/login` (admin).

## Deploy ke Vercel (Gratis / Hobby Plan)

1. Pastikan folder `data/`, `.env*`, `kredensial.txt`, dan `*.csv` **tidak** masuk Git (sudah tercantum di `.gitignore`).
2. Push repository ke GitHub, lalu impor proyek di [Vercel](https://vercel.com) (pilih Hobby plan untuk penggunaan non-komersial).
3. Tambahkan **Environment Variables** berikut di pengaturan proyek Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `CRON_SECRET` *(isi dengan string acak yang aman)*
   > **Penting:** Jangan masukkan `SUPABASE_SECRET_KEY` ke Vercel.
4. Deploy. Cron job pada `vercel.json` akan otomatis memanggil `/api/ping` setiap hari agar project Supabase Free tidak dijeda.
