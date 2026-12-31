"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  type GeoJSONData,
  type LapisanKode,
  formatNoRumah,
} from "@/types/peta";

export interface ActionResult<T = unknown> {
  ok: boolean;
  message: string;
  data?: T;
}

async function requireAdminClient() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Sesi login tidak valid. Silakan masuk kembali.");
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError || !isAdmin) {
    throw new Error("Akses ditolak. Akun Anda bukan admin.");
  }

  return supabase;
}

function validateLatLng(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return "Nilai lintang (latitude) tidak valid.";
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return "Nilai bujur (longitude) tidak valid.";
  }
  return null;
}

function validateRumahInput(input: {
  no_rumah: number;
  nama: string;
  rt: number;
  lat: number;
  lng: number;
}): string | null {
  if (!Number.isInteger(input.no_rumah) || input.no_rumah <= 0) {
    return "Nomor rumah harus berupa bilangan bulat positif.";
  }
  if (!input.nama.trim()) {
    return "Nama pemilik rumah wajib diisi.";
  }
  if (!Number.isInteger(input.rt) || input.rt < 1 || input.rt > 4) {
    return "RT harus dipilih antara RT 001 sampai RT 004.";
  }
  return validateLatLng(input.lat, input.lng);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createRumahAction(input: {
  no_rumah: number;
  nama: string;
  rt: number;
  lat: number;
  lng: number;
}): Promise<ActionResult> {
  const validationError = validateRumahInput(input);
  if (validationError) {
    return { ok: false, message: validationError };
  }

  try {
    const supabase = await requireAdminClient();
    const { data, error } = await supabase
      .from("rumah")
      .insert({
        no_rumah: input.no_rumah,
        nama: input.nama.trim(),
        rt: input.rt,
        lat: input.lat,
        lng: input.lng,
      })
      .select("id, no_rumah, nama, rt, lat, lng, updated_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          message: `Nomor rumah ${formatNoRumah(input.no_rumah)} sudah digunakan. Pilih nomor lain.`,
        };
      }
      return { ok: false, message: `Gagal menambah rumah: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return {
      ok: true,
      message: `Rumah No. ${formatNoRumah(input.no_rumah)} berhasil ditambahkan.`,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

export async function updateRumahAction(input: {
  id: number;
  no_rumah: number;
  nama: string;
  rt: number;
  lat: number;
  lng: number;
}): Promise<ActionResult> {
  if (!Number.isInteger(input.id) || input.id <= 0) {
    return { ok: false, message: "ID rumah tidak valid." };
  }
  const validationError = validateRumahInput(input);
  if (validationError) {
    return { ok: false, message: validationError };
  }

  try {
    const supabase = await requireAdminClient();
    const { data, error } = await supabase
      .from("rumah")
      .update({
        no_rumah: input.no_rumah,
        nama: input.nama.trim(),
        rt: input.rt,
        lat: input.lat,
        lng: input.lng,
      })
      .eq("id", input.id)
      .select("id, no_rumah, nama, rt, lat, lng, updated_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          message: `Nomor rumah ${formatNoRumah(input.no_rumah)} sudah digunakan oleh rumah lain.`,
        };
      }
      return { ok: false, message: `Gagal memperbarui rumah: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return {
      ok: true,
      message: `Rumah No. ${formatNoRumah(input.no_rumah)} berhasil diperbarui.`,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

export async function deleteRumahAction(id: number): Promise<ActionResult> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: "ID rumah tidak valid." };
  }

  try {
    const supabase = await requireAdminClient();
    const { error } = await supabase.from("rumah").delete().eq("id", id);

    if (error) {
      return { ok: false, message: `Gagal menghapus rumah: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return { ok: true, message: "Data rumah berhasil dihapus." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

export async function createFasumAction(input: {
  jenis: string;
  nama: string | null;
  lat: number;
  lng: number;
}): Promise<ActionResult> {
  if (!input.jenis.trim()) {
    return { ok: false, message: "Jenis fasilitas umum wajib diisi." };
  }
  const coordErr = validateLatLng(input.lat, input.lng);
  if (coordErr) return { ok: false, message: coordErr };

  try {
    const supabase = await requireAdminClient();
    const { data, error } = await supabase
      .from("fasum")
      .insert({
        jenis: input.jenis.trim(),
        nama: input.nama?.trim() ? input.nama.trim() : null,
        lat: input.lat,
        lng: input.lng,
      })
      .select("id, jenis, nama, lat, lng")
      .single();

    if (error) {
      return { ok: false, message: `Gagal menambah fasum: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return { ok: true, message: "Fasilitas umum berhasil ditambahkan.", data };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

export async function updateFasumAction(input: {
  id: number;
  jenis: string;
  nama: string | null;
  lat: number;
  lng: number;
}): Promise<ActionResult> {
  if (!Number.isInteger(input.id) || input.id <= 0) {
    return { ok: false, message: "ID fasum tidak valid." };
  }
  if (!input.jenis.trim()) {
    return { ok: false, message: "Jenis fasilitas umum wajib diisi." };
  }
  const coordErr = validateLatLng(input.lat, input.lng);
  if (coordErr) return { ok: false, message: coordErr };

  try {
    const supabase = await requireAdminClient();
    const { data, error } = await supabase
      .from("fasum")
      .update({
        jenis: input.jenis.trim(),
        nama: input.nama?.trim() ? input.nama.trim() : null,
        lat: input.lat,
        lng: input.lng,
      })
      .eq("id", input.id)
      .select("id, jenis, nama, lat, lng")
      .single();

    if (error) {
      return { ok: false, message: `Gagal memperbarui fasum: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return { ok: true, message: "Fasilitas umum berhasil diperbarui.", data };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

export async function deleteFasumAction(id: number): Promise<ActionResult> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: "ID fasum tidak valid." };
  }

  try {
    const supabase = await requireAdminClient();
    const { error } = await supabase.from("fasum").delete().eq("id", id);

    if (error) {
      return { ok: false, message: `Gagal menghapus fasum: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return { ok: true, message: "Fasilitas umum berhasil dihapus." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}

const ALLOWED_GEOMETRY_BY_KODE: Record<LapisanKode, string[]> = {
  batas_rt: ["Polygon", "MultiPolygon"],
  batas_luar: ["Polygon", "MultiPolygon"],
  jalan: ["LineString", "MultiLineString"],
};

export async function updateLapisanAction(
  kode: LapisanKode,
  geojson: GeoJSONData
): Promise<ActionResult> {
  if (!["batas_rt", "batas_luar", "jalan"].includes(kode)) {
    return { ok: false, message: "Kode lapisan tidak valid." };
  }
  if (
    !geojson ||
    geojson.type !== "FeatureCollection" ||
    !Array.isArray(geojson.features) ||
    geojson.features.length === 0
  ) {
    return {
      ok: false,
      message: "File harus berupa GeoJSON FeatureCollection yang memiliki minimal 1 fitur.",
    };
  }

  const allowedTypes = ALLOWED_GEOMETRY_BY_KODE[kode];
  const invalidFeature = geojson.features.find(
    (f) => !f.geometry || !allowedTypes.includes(f.geometry.type)
  );
  if (invalidFeature) {
    return {
      ok: false,
      message: `Tipe geometri tidak sesuai untuk ${kode}. Diharapkan: ${allowedTypes.join(" / ")}.`,
    };
  }

  try {
    const supabase = await requireAdminClient();
    const { error } = await supabase
      .from("lapisan")
      .upsert({ kode, geojson }, { onConflict: "kode" });

    if (error) {
      return { ok: false, message: `Gagal menyimpan lapisan: ${error.message}` };
    }

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/peta");
    revalidatePath("/admin/data");
    return {
      ok: true,
      message: `Lapisan ${kode} berhasil diperbarui (${geojson.features.length} fitur).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan server.",
    };
  }
}
