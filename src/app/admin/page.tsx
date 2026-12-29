import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/admin/actions";
import AdminDashboard from "@/components/AdminDashboard";
import { createClient } from "@/lib/supabase/server";
import type { Fasum, GeoJSONData, LapisanKode, RumahAdmin } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: isAdmin } = await supabase.rpc("is_admin");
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
    />
  );
}
