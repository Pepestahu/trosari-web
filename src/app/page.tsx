import PublicMapShell from "@/components/PublicMapShell";
import { createClient } from "@/lib/supabase/server";
import type { Fasum, GeoJSONData, LapisanKode, RumahPublik } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();

  const rumahRes = await supabase
    .from("rumah_publik")
    .select("id, no_rumah, nama, rt, lat, lng")
    .order("no_rumah", { ascending: true });

  let rumahList: RumahPublik[] = [];
  if (rumahRes.error) {
    // Fallback jika view rumah_publik di Supabase belum diperbarui untuk menyertakan nama
    const fallback = await supabase
      .from("rumah_publik")
      .select("id, no_rumah, rt, lat, lng")
      .order("no_rumah", { ascending: true });
    rumahList = (fallback.data ?? []).map((r) => ({ ...r, nama: "" })) as RumahPublik[];
  } else {
    rumahList = (rumahRes.data ?? []) as RumahPublik[];
  }

  const [fasumRes, lapisanRes] = await Promise.all([
    supabase
      .from("fasum")
      .select("id, jenis, nama, lat, lng")
      .order("id", { ascending: true }),
    supabase.from("lapisan").select("kode, geojson"),
  ]);

  const fasumList = (fasumRes.data ?? []) as Fasum[];

  const lapisanMap: Partial<Record<LapisanKode, GeoJSONData>> = {};
  for (const row of lapisanRes.data ?? []) {
    lapisanMap[row.kode as LapisanKode] = row.geojson as GeoJSONData;
  }

  return (
    <PublicMapShell
      rumahList={rumahList}
      fasumList={fasumList}
      lapisanMap={lapisanMap}
    />
  );
}
