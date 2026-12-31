import { redirect } from "next/navigation";
import AdminDataTableShell from "@/components/AdminDataTableShell";
import { getAdminContext } from "@/lib/adminAuth";
import type { RumahAdmin } from "@/types/peta";

export const dynamic = "force-dynamic";

export default async function AdminDataPage() {
  const { supabase, isAdmin } = await getAdminContext();
  if (!isAdmin) {
    redirect("/admin");
  }

  const { data } = await supabase
    .from("rumah")
    .select("id, no_rumah, nama, rt, lat, lng, updated_at")
    .order("no_rumah", { ascending: true });

  return <AdminDataTableShell initialRumah={(data ?? []) as RumahAdmin[]} />;
}
