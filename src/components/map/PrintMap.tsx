"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { GeoJSON, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { createFasumIcon } from "@/lib/mapIcons";
import {
  type Fasum,
  type GeoJSONData,
  type LapisanKode,
  type RumahAdmin,
  type ZoomSensitivity,
  RT_COLORS,
  ZOOM_SENSITIVITY_CONFIG,
  formatNoRumah,
  getRtPolygonColor,
} from "@/types/peta";

interface PrintMapProps {
  rumahList: RumahAdmin[];
  fasumList: Fasum[];
  lapisanMap: Partial<Record<LapisanKode, GeoJSONData>>;
  basemap: "satelit" | "osm";
  zoomSensitivity: ZoomSensitivity;
}

const DEFAULT_CENTER: [number, number] = [-8.1285, 110.6745];

function FitToBounds({
  batasLuar,
  zoomSensitivity,
}: {
  batasLuar?: GeoJSONData;
  zoomSensitivity: ZoomSensitivity;
}) {
  const map = useMap();

  useEffect(() => {
    const cfg = ZOOM_SENSITIVITY_CONFIG[zoomSensitivity];
    L.Util.setOptions(map, {
      wheelPxPerZoomLevel: cfg.wheelPxPerZoomLevel,
      zoomSnap: cfg.zoomSnap,
      zoomDelta: cfg.zoomDelta,
    });
  }, [zoomSensitivity, map]);

  useEffect(() => {
    if (!batasLuar?.features?.length) return;
    try {
      const bounds = L.geoJSON(
        batasLuar as unknown as GeoJSON.GeoJsonObject
      ).getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [16, 16] });
      }
    } catch {
      // Abaikan jika geometri tidak valid
    }
  }, [batasLuar, map]);

  return null;
}

function createPrintRumahIcon(noRumah: number, rt: number) {
  const color = RT_COLORS[rt] ?? "#334155";
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;font-size:9px;font-weight:700;line-height:1;padding:2px 4px;border-radius:9999px;border:1px solid #fff;white-space:nowrap;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,0.45);">${formatNoRumah(noRumah)}</div>`,
    iconSize: [28, 15],
    iconAnchor: [14, 7],
  });
}

export default function PrintMap({
  rumahList,
  fasumList,
  lapisanMap,
  basemap,
  zoomSensitivity,
}: PrintMapProps) {
  const keyPrefix = useMemo(() => basemap, [basemap]);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={16}
        zoomSnap={0.25}
        zoomDelta={0.5}
        wheelPxPerZoomLevel={100}
        zoomControl={false}
        attributionControl={true}
        className="h-full w-full z-0"
      >
        {basemap === "satelit" ? (
          <TileLayer
            key={`${keyPrefix}-sat`}
            attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={17}
            maxZoom={20}
            crossOrigin="anonymous"
          />
        ) : (
          <TileLayer
            key={`${keyPrefix}-osm`}
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxNativeZoom={19}
            maxZoom={20}
            crossOrigin="anonymous"
          />
        )}

        <FitToBounds
          batasLuar={lapisanMap.batas_luar}
          zoomSensitivity={zoomSensitivity}
        />

        {lapisanMap.batas_luar && (
          <GeoJSON
            data={lapisanMap.batas_luar as unknown as GeoJSON.GeoJsonObject}
            style={{
              color: "#0f172a",
              weight: 2.5,
              dashArray: "5 4",
              fillOpacity: 0.02,
            }}
          />
        )}

        {lapisanMap.batas_rt && (
          <GeoJSON
            data={lapisanMap.batas_rt as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const color = getRtPolygonColor(feature?.properties?.RT);
              return {
                color,
                weight: 2,
                fillColor: color,
                fillOpacity: 0.25,
              };
            }}
          />
        )}

        {lapisanMap.jalan && (
          <GeoJSON
            data={lapisanMap.jalan as unknown as GeoJSON.GeoJsonObject}
            style={{
              color: "#f59e0b",
              weight: 2,
              opacity: 0.95,
            }}
          />
        )}

        {fasumList.map((f) => (
          <Marker
            key={`print-fasum-${f.id}`}
            position={[f.lat, f.lng]}
            icon={createFasumIcon(f.jenis)}
            interactive={false}
          />
        ))}

        {rumahList.map((r) => (
          <Marker
            key={`print-rumah-${r.id}`}
            position={[r.lat, r.lng]}
            icon={createPrintRumahIcon(r.no_rumah, r.rt)}
            interactive={false}
          />
        ))}
      </MapContainer>

      {/* Simbol Arah Utara (U) */}
      <div className="pointer-events-none absolute left-4 top-1/3 z-500 flex flex-col items-center drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
        <span className="text-xl font-black text-white leading-none mb-0.5">
          U
        </span>
        <svg viewBox="0 0 24 40" width="26" height="42">
          <polygon points="12,2 22,36 12,28" fill="#ffffff" />
          <polygon points="12,2 2,36 12,28" fill="#1e293b" stroke="#ffffff" strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
}
