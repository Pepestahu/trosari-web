import { redirect } from "next/navigation";
import PrintNumberPlatesShell from "@/components/PrintNumberPlatesShell";
import { createClient } from "@/lib/supabase/server";
import type { RumahAdmin } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminCetakNomorPage() {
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

  const { data } = await supabase
    .from("rumah")
    .select("id, no_rumah, nama, rt, lat, lng, updated_at")
    .order("no_rumah", { ascending: true });

  return <PrintNumberPlatesShell rumahList={(data ?? []) as RumahAdmin[]} />;
}
