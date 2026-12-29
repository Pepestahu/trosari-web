import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

type GeoJSONPoint = {
  type: "Point";
  coordinates: [number, number];
};

type GeoJSONFeature<P = Record<string, unknown>, G = unknown> = {
  type: "Feature";
  properties: P | null;
  geometry: G | null;
};

type GeoJSONCollection<P = Record<string, unknown>, G = unknown> = {
  type: "FeatureCollection";
  features: GeoJSONFeature<P, G>[];
};

function loadLocalEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (fs.existsSync(filePath)) {
      if (typeof process.loadEnvFile === "function") {
        process.loadEnvFile(filePath);
      } else {
        const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;
          const eqIdx = trimmed.indexOf("=");
          if (eqIdx === -1) continue;
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if (!(key in process.env)) {
            process.env[key] = val;
          }
        }
      }
    }
  }
}

function readGeoJSON<P = Record<string, unknown>, G = unknown>(
  filename: string
): GeoJSONCollection<P, G> {
  const filePath = path.resolve(process.cwd(), "data", filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File tidak ditemukan: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as GeoJSONCollection<P, G>;
}

function parseRt(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isInteger(raw)) {
    return raw >= 1 && raw <= 4 ? raw : null;
  }
  if (typeof raw === "string") {
    const match = raw.match(/(\d+)/);
    if (!match) return null;
    const num = Number.parseInt(match[1], 10);
    return num >= 1 && num <= 4 ? num : null;
  }
  return null;
}

function isValidPoint(geom: unknown): geom is GeoJSONPoint {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as Partial<GeoJSONPoint>;
  if (g.type !== "Point" || !Array.isArray(g.coordinates) || g.coordinates.length < 2) {
    return false;
  }
  const [lng, lat] = g.coordinates;
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

async function main() {
  loadLocalEnv();

  const timpa = process.argv.includes("--timpa");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    console.error(
      "Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY harus diisi di .env.local."
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Menjalankan seed database Trosari 1 (mode: ${timpa ? "TIMPA" : "AMAN / TANPA TIMPA"})...\n`);

  // 1. Seed tabel rumah
  const rumahGeo = readGeoJSON<{
    no_rumah?: unknown;
    "Daftar_Rumah_Trosari1_3digit-v2_nama"?: unknown;
    "Daftar_Rumah_Trosari1_3digit-v2_RT"?: unknown;
  }>("rumah.geojson");

  const seenNoRumah = new Set<number>();
  const duplicateNumbers: number[] = [];
  const emptyNames: number[] = [];
  const invalidRt: Array<{ no_rumah: unknown; rt: unknown }> = [];
  const invalidGeom: unknown[] = [];

  const validRumah: Array<{
    no_rumah: number;
    nama: string;
    rt: number;
    lat: number;
    lng: number;
  }> = [];

  for (const feature of rumahGeo.features) {
    const props = feature.properties ?? {};
    const noRumah = Number(props.no_rumah);
    const rawNama = props["Daftar_Rumah_Trosari1_3digit-v2_nama"];
    const nama = typeof rawNama === "string" ? rawNama.trim() : "";
    const rt = parseRt(props["Daftar_Rumah_Trosari1_3digit-v2_RT"]);

    if (!Number.isInteger(noRumah) || noRumah <= 0) {
      invalidGeom.push(props.no_rumah);
      continue;
    }

    if (seenNoRumah.has(noRumah)) {
      duplicateNumbers.push(noRumah);
      continue;
    }
    seenNoRumah.add(noRumah);

    if (!nama) {
      emptyNames.push(noRumah);
      continue;
    }

    if (rt === null) {
      invalidRt.push({ no_rumah: noRumah, rt: props["Daftar_Rumah_Trosari1_3digit-v2_RT"] });
      continue;
    }

    if (!isValidPoint(feature.geometry)) {
      invalidGeom.push(noRumah);
      continue;
    }

    const [lng, lat] = feature.geometry.coordinates;
    validRumah.push({ no_rumah: noRumah, nama, rt, lat, lng });
  }

  console.log("=== Laporan Data Rumah ===");
  console.log(`Total fitur di rumah.geojson : ${rumahGeo.features.length} (target brief: 88)`);
  console.log(`Data valid siap diproses    : ${validRumah.length}`);
  console.log(`Nomor rumah ganda           : ${duplicateNumbers.length}${duplicateNumbers.length ? ` (${duplicateNumbers.join(", ")})` : ""}`);
  console.log(`Nama warga kosong           : ${emptyNames.length}${emptyNames.length ? ` (no_rumah: ${emptyNames.join(", ")})` : ""}`);
  console.log(`RT tidak valid              : ${invalidRt.length}${invalidRt.length ? ` (${JSON.stringify(invalidRt)})` : ""}`);
  console.log(`Geometri/nomor tidak valid  : ${invalidGeom.length}`);

  if (timpa) {
    const { error } = await supabase
      .from("rumah")
      .upsert(validRumah, { onConflict: "no_rumah" });
    if (error) throw new Error(`Gagal upsert rumah: ${error.message}`);
    console.log(`Rumah ditimpa/diperbarui    : ${validRumah.length} baris\n`);
  } else {
    const { data: existingRows, error: fetchErr } = await supabase
      .from("rumah")
      .select("no_rumah");
    if (fetchErr) throw new Error(`Gagal membaca tabel rumah: ${fetchErr.message}`);

    const existingSet = new Set((existingRows ?? []).map((r) => r.no_rumah as number));
    const toInsert = validRumah.filter((r) => !existingSet.has(r.no_rumah));

    if (toInsert.length > 0) {
      const { error: insertErr } = await supabase.from("rumah").insert(toInsert);
      if (insertErr) throw new Error(`Gagal insert rumah baru: ${insertErr.message}`);
    }
    console.log(`Rumah baru ditambahkan      : ${toInsert.length} baris`);
    console.log(`Rumah dilewati (sudah ada)  : ${validRumah.length - toInsert.length} baris\n`);
  }

  // 2. Seed tabel fasum
  const fasumGeo = readGeoJSON<{ jenis?: unknown; nama?: unknown }>("fasum.geojson");
  const validFasum = fasumGeo.features
    .filter((f) => isValidPoint(f.geometry))
    .map((f) => {
      const props = f.properties ?? {};
      const [lng, lat] = (f.geometry as GeoJSONPoint).coordinates;
      const jenis =
        typeof props.jenis === "string" && props.jenis.trim()
          ? props.jenis.trim()
          : "lainnya";
      const nama =
        typeof props.nama === "string" && props.nama.trim() ? props.nama.trim() : null;
      return { jenis, nama, lat, lng };
    });

  if (timpa) {
    const { error: delErr } = await supabase.from("fasum").delete().gt("id", 0);
    if (delErr) throw new Error(`Gagal mengosongkan fasum: ${delErr.message}`);
    if (validFasum.length > 0) {
      const { error: insErr } = await supabase.from("fasum").insert(validFasum);
      if (insErr) throw new Error(`Gagal insert fasum: ${insErr.message}`);
    }
    console.log(`=== Laporan Fasum ===\nFasum ditimpa: ${validFasum.length} titik\n`);
  } else {
    const { data: existingFasum, error: fetchFasumErr } = await supabase
      .from("fasum")
      .select("jenis, nama, lat, lng");
    if (fetchFasumErr) throw new Error(`Gagal membaca tabel fasum: ${fetchFasumErr.message}`);

    const keyOf = (item: { jenis: string; nama: string | null; lat: number; lng: number }) =>
      `${item.jenis}|${item.nama ?? ""}|${item.lat.toFixed(6)}|${item.lng.toFixed(6)}`;
    const existingKeys = new Set((existingFasum ?? []).map(keyOf));
    const newFasum = validFasum.filter((f) => !existingKeys.has(keyOf(f)));

    if (newFasum.length > 0) {
      const { error: insErr } = await supabase.from("fasum").insert(newFasum);
      if (insErr) throw new Error(`Gagal insert fasum baru: ${insErr.message}`);
    }
    console.log(
      `=== Laporan Fasum ===\nTotal di file: ${validFasum.length} | Ditambahkan: ${newFasum.length} | Dilewati: ${validFasum.length - newFasum.length}\n`
    );
  }

  // 3. Seed tabel lapisan (batas_rt, batas_luar, jalan)
  const lapisanList: Array<{ kode: "batas_rt" | "batas_luar" | "jalan"; file: string }> = [
    { kode: "batas_rt", file: "batas_rt.geojson" },
    { kode: "batas_luar", file: "batas_luar.geojson" },
    { kode: "jalan", file: "jalan.geojson" },
  ];

  console.log("=== Laporan Lapisan ===");
  if (timpa) {
    for (const item of lapisanList) {
      const geojson = readGeoJSON(item.file);
      const { error } = await supabase
        .from("lapisan")
        .upsert({ kode: item.kode, geojson }, { onConflict: "kode" });
      if (error) throw new Error(`Gagal upsert lapisan ${item.kode}: ${error.message}`);
      console.log(`- ${item.kode}: ditimpa (${geojson.features.length} fitur)`);
    }
  } else {
    const { data: existingLapisan, error: fetchLapErr } = await supabase
      .from("lapisan")
      .select("kode");
    if (fetchLapErr) throw new Error(`Gagal membaca tabel lapisan: ${fetchLapErr.message}`);
    const existingKode = new Set((existingLapisan ?? []).map((l) => l.kode as string));

    for (const item of lapisanList) {
      const geojson = readGeoJSON(item.file);
      if (existingKode.has(item.kode)) {
        console.log(`- ${item.kode}: dilewati (sudah ada)`);
      } else {
        const { error } = await supabase
          .from("lapisan")
          .insert({ kode: item.kode, geojson });
        if (error) throw new Error(`Gagal insert lapisan ${item.kode}: ${error.message}`);
        console.log(`- ${item.kode}: ditambahkan (${geojson.features.length} fitur)`);
      }
    }
  }

  console.log("\nSeed selesai!");
}

main().catch((err) => {
  console.error("Seed gagal:", err);
  process.exit(1);
});
