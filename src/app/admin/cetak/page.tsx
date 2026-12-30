import { redirect } from "next/navigation";
import PrintPosterShell from "@/components/PrintPosterShell";
import { createClient } from "@/lib/supabase/server";
import type { Fasum, GeoJSONData, LapisanKode, RumahAdmin } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminCetakPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) {
    redirect("/admin");
  }

  const [rumahRes, fasumRes, lapisanRes] = await Promise.all([
    supabase
      .from("rumah")
      .select("id, no_rumah, nama, rt, lat, lng, updated_at")
      .order("no_rumah", { ascending: true }),
    supabase
      .from("fasum")
      .select("id, jenis, nama, lat, lng")
      .order("id", { ascending: true }),
    supabase.from("lapisan").select("kode, geojson"),
  ]);

  const rumahList = (rumahRes.data ?? []) as RumahAdmin[];
  const fasumList = (fasumRes.data ?? []) as Fasum[];
  const lapisanMap: Partial<Record<LapisanKode, GeoJSONData>> = {};

  for (const row of lapisanRes.data ?? []) {
    lapisanMap[row.kode as LapisanKode] = row.geojson as GeoJSONData;
  }

  return (
    <PrintPosterShell
      rumahList={rumahList}
      fasumList={fasumList}
      lapisanMap={lapisanMap}
    />
  );
}
