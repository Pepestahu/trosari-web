export type LapisanKode = "batas_rt" | "batas_luar" | "jalan";

export interface RumahPublik {
  id: number;
  no_rumah: number;
  nama?: string;
  rt: number;
  lat: number;
  lng: number;
}

export interface RumahAdmin extends RumahPublik {
  nama: string;
  updated_at: string;
}

export interface Fasum {
  id: number;
  jenis: string;
  nama: string | null;
  lat: number;
  lng: number;
}

export interface GeoJSONData {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties?: Record<string, unknown> | null;
    geometry: {
      type: string;
      coordinates: unknown;
    } | null;
  }>;
}

export interface LapisanRow {
  kode: LapisanKode;
  geojson: GeoJSONData;
  updated_at: string;
}

export const RT_COLORS: Record<number, string> = {
  1: "#2563eb", // biru
  2: "#16a34a", // hijau
  3: "#d97706", // oranye
  4: "#9333ea", // ungu
};

export const RT_BG_CLASSES: Record<number, string> = {
  1: "bg-blue-600",
  2: "bg-green-600",
  3: "bg-amber-600",
  4: "bg-purple-600",
};

export function formatNoRumah(no: number): string {
  return String(no).padStart(3, "0");
}

export function getRtPolygonColor(rtValue: unknown): string {
  if (typeof rtValue === "string") {
    const lower = rtValue.toLowerCase();
    if (lower.includes("sultan")) return "#78716c";
    const match = rtValue.match(/(\d+)/);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (RT_COLORS[num]) return RT_COLORS[num];
    }
  }
  return "#64748b";
}

export function parseRtNumber(rtValue: unknown): number | null {
  if (typeof rtValue === "number" && Number.isInteger(rtValue)) return rtValue;
  if (typeof rtValue === "string") {
    const match = rtValue.match(/(\d+)/);
    if (match) return Number.parseInt(match[1], 10);
  }
  return null;
}

export type ZoomSensitivity = "halus" | "sedang" | "cepat";
export type RumahStyle = "pill" | "ikon";

export const ZOOM_SENSITIVITY_CONFIG: Record<
  ZoomSensitivity,
  { label: string; wheelPxPerZoomLevel: number; zoomSnap: number; zoomDelta: number }
> = {
  halus: {
    label: "Halus",
    wheelPxPerZoomLevel: 180,
    zoomSnap: 0.25,
    zoomDelta: 0.25,
  },
  sedang: {
    label: "Sedang",
    wheelPxPerZoomLevel: 100,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
  },
  cepat: {
    label: "Cepat",
    wheelPxPerZoomLevel: 50,
    zoomSnap: 0.5,
    zoomDelta: 1,
  },
};
