import { redirect } from "next/navigation";
import AdminDashboard from "@/components/AdminDashboard";
import { getAdminContext } from "@/lib/adminAuth";
import type { Fasum, GeoJSONData, LapisanKode, RumahAdmin } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminPetaPage({
  searchParams,
}: {
  searchParams: Promise<{ tambah?: string; rumah?: string }>;
}) {
  const { supabase, user, isAdmin } = await getAdminContext();
  if (!isAdmin) {
    redirect("/admin");
  }

  const params = await searchParams;
  const initialAddRumah = params.tambah === "rumah";
  const initialSelectedRumahId = params.rumah
    ? Number.parseInt(params.rumah, 10)
    : null;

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

  const initialRumah = (rumahRes.data ?? []) as RumahAdmin[];
  const initialFasum = (fasumRes.data ?? []) as Fasum[];
  const initialLapisan: Partial<Record<LapisanKode, GeoJSONData>> = {};

  for (const row of lapisanRes.data ?? []) {
    initialLapisan[row.kode as LapisanKode] = row.geojson as GeoJSONData;
  }

  return (
    <AdminDashboard
      initialRumah={initialRumah}
      initialFasum={initialFasum}
      initialLapisan={initialLapisan}
      userEmail={user.email ?? "Admin"}
      initialAddRumah={initialAddRumah}
      initialSelectedRumahId={
        initialSelectedRumahId && Number.isInteger(initialSelectedRumahId)
          ? initialSelectedRumahId
          : null
      }
    />
  );
}
