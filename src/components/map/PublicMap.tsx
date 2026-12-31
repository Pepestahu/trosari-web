"use client";

import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  GeoJSON,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  type LabelPlacement,
  computeLabelPlacements,
  createFasumIcon,
  createRumahHouseIcon,
} from "@/lib/mapIcons";
import {
  type Fasum,
  type GeoJSONData,
  type LapisanKode,
  type RumahPublik,
  type RumahStyle,
  type ZoomSensitivity,
  RT_COLORS,
  ZOOM_SENSITIVITY_CONFIG,
  formatNoRumah,
  getRtPolygonColor,
  parseRtNumber,
} from "@/types/peta";

export interface LayerVisibility {
  batas_luar: boolean;
  batas_rt: boolean;
  jalan: boolean;
  fasum: boolean;
  rumah: boolean;
}

export type BasemapMode = "osm" | "satelit";

interface PublicMapProps {
  rumahList: RumahPublik[];
  fasumList: Fasum[];
  lapisanMap: Partial<Record<LapisanKode, GeoJSONData>>;
  layers: LayerVisibility;
  basemap: BasemapMode;
  zoomSensitivity: ZoomSensitivity;
  rumahStyle: RumahStyle;
  antiOverlap: boolean;
  rtFilter: number | "semua";
  selectedRumahId: number | null;
  selectedFasumId: number | null;
  onSelectRumah?: (rumah: RumahPublik) => void;
  onSelectFasum?: (fasum: Fasum) => void;
}

const DEFAULT_CENTER: [number, number] = [-8.1285, 110.6745];
const DEFAULT_ZOOM = 16;

function MapController({
  batasLuar,
  batasRt,
  rtFilter,
  zoomSensitivity,
  rumahList,
  fasumList,
  selectedRumahId,
  selectedFasumId,
  antiOverlap,
  onPlacementsChange,
}: {
  batasLuar?: GeoJSONData;
  batasRt?: GeoJSONData;
  rtFilter: number | "semua";
  zoomSensitivity: ZoomSensitivity;
  rumahList: RumahPublik[];
  fasumList: Fasum[];
  selectedRumahId: number | null;
  selectedFasumId: number | null;
  antiOverlap: boolean;
  onPlacementsChange: (p: Record<number, LabelPlacement>) => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!antiOverlap) {
      onPlacementsChange({});
      return;
    }
    const timer = setTimeout(() => {
      onPlacementsChange(computeLabelPlacements(map, rumahList, fasumList));
    }, 120);
    return () => clearTimeout(timer);
  }, [antiOverlap, rumahList, fasumList, map, onPlacementsChange]);

  useMapEvents({
    zoomend() {
      if (antiOverlap) {
        onPlacementsChange(computeLabelPlacements(map, rumahList, fasumList));
      }
    },
    moveend() {
      if (antiOverlap) {
        onPlacementsChange(computeLabelPlacements(map, rumahList, fasumList));
      }
    },
  });

  useEffect(() => {
    const cfg = ZOOM_SENSITIVITY_CONFIG[zoomSensitivity];
    L.Util.setOptions(map, {
      wheelPxPerZoomLevel: cfg.wheelPxPerZoomLevel,
      zoomSnap: cfg.zoomSnap,
      zoomDelta: cfg.zoomDelta,
    });
  }, [zoomSensitivity, map]);

  useEffect(() => {
    if (rtFilter !== "semua" && batasRt?.features?.length) {
      const matching = batasRt.features.filter(
        (f) => parseRtNumber(f.properties?.RT) === rtFilter
      );
      if (matching.length > 0) {
        try {
          const fc = { type: "FeatureCollection", features: matching };
          const bounds = L.geoJSON(fc as unknown as GeoJSON.GeoJsonObject).getBounds();
          if (bounds.isValid()) {
            map.flyToBounds(bounds, {
              padding: [36, 36],
              maxZoom: 18,
              duration: 0.7,
            });
            return;
          }
        } catch {
          // Abaikan jika geometri tidak valid
        }
      }
    }

    if (!batasLuar || !batasLuar.features?.length) return;
    try {
      const bounds = L.geoJSON(batasLuar as unknown as GeoJSON.GeoJsonObject).getBounds();
      if (bounds.isValid()) {
        map.flyToBounds(bounds, { padding: [24, 24], duration: 0.6 });
      }
    } catch {
      // Abaikan jika geometri tidak valid
    }
  }, [batasLuar, batasRt, rtFilter, map]);

  useEffect(() => {
    if (selectedRumahId === null) return;
    const target = rumahList.find((r) => r.id === selectedRumahId);
    if (target) {
      map.flyTo([target.lat, target.lng], 18, { duration: 0.7 });
    }
  }, [selectedRumahId, rumahList, map]);

  useEffect(() => {
    if (selectedFasumId === null) return;
    const target = fasumList.find((f) => f.id === selectedFasumId);
    if (target) {
      map.flyTo([target.lat, target.lng], 18, { duration: 0.7 });
    }
  }, [selectedFasumId, fasumList, map]);

  return null;
}

function createRumahIcon(noRumah: number, rt: number, isSelected: boolean) {
  const color = RT_COLORS[rt] ?? "#334155";
  const ring = isSelected ? "box-shadow: 0 0 0 3px #facc15, 0 2px 6px rgba(0,0,0,0.45);" : "box-shadow: 0 1px 4px rgba(0,0,0,0.4);";
  const scale = isSelected ? "transform: scale(1.18);" : "";
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;font-size:10px;font-weight:700;line-height:1;padding:3px 5px;border-radius:9999px;border:1.5px solid #fff;white-space:nowrap;text-align:center;${ring}${scale}">${formatNoRumah(noRumah)}</div>`,
    iconSize: [32, 18],
    iconAnchor: [16, 9],
  });
}

function createRtLabelIcon(label: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:rgba(255,255,255,0.85);color:#0f172a;font-size:11px;font-weight:700;padding:2px 6px;border-radius:4px;border:1px solid rgba(15,23,42,0.2);white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,0.15);">${label}</div>`,
    iconSize: [70, 20],
    iconAnchor: [35, 10],
  });
}

export default function PublicMap({
  rumahList,
  fasumList,
  lapisanMap,
  layers,
  basemap,
  zoomSensitivity,
  rumahStyle,
  antiOverlap,
  rtFilter,
  selectedRumahId,
  selectedFasumId,
  onSelectRumah,
  onSelectFasum,
}: PublicMapProps) {
  const [placements, setPlacements] = useState<Record<number, LabelPlacement>>({});
  const rtLabels = useMemo(() => {
    const batasRt = lapisanMap.batas_rt;
    if (!batasRt?.features) return [];
    const items: Array<{ label: string; lat: number; lng: number }> = [];
    for (const feat of batasRt.features) {
      const rtLabel = feat.properties?.RT;
      if (typeof rtLabel !== "string" || !rtLabel.trim()) continue;
      try {
        const bounds = L.geoJSON(feat as unknown as GeoJSON.GeoJsonObject).getBounds();
        if (bounds.isValid()) {
          const center = bounds.getCenter();
          items.push({ label: rtLabel.trim(), lat: center.lat, lng: center.lng });
        }
      } catch {
        // Abaikan fitur yang tidak valid
      }
    }
    return items;
  }, [lapisanMap.batas_rt]);

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      zoomSnap={0.25}
      zoomDelta={0.5}
      wheelPxPerZoomLevel={100}
      className="h-full w-full z-0"
      scrollWheelZoom={true}
    >
      {basemap === "satelit" ? (
        <TileLayer
          key="satelit"
          attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          maxNativeZoom={17}
          maxZoom={20}
        />
      ) : (
        <TileLayer
          key="osm"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxNativeZoom={19}
          maxZoom={20}
        />
      )}

      <MapController
        batasLuar={lapisanMap.batas_luar}
        batasRt={lapisanMap.batas_rt}
        rtFilter={rtFilter}
        zoomSensitivity={zoomSensitivity}
        rumahList={rumahList}
        fasumList={fasumList}
        selectedRumahId={selectedRumahId}
        selectedFasumId={selectedFasumId}
        antiOverlap={antiOverlap}
        onPlacementsChange={setPlacements}
      />

      {layers.batas_luar && lapisanMap.batas_luar && (
        <GeoJSON
          key="batas_luar"
          data={lapisanMap.batas_luar as unknown as GeoJSON.GeoJsonObject}
          style={{
            color: "#0f172a",
            weight: 2.5,
            dashArray: "6 4",
            fillOpacity: 0.03,
          }}
        />
      )}

      {layers.batas_rt && lapisanMap.batas_rt && (
        <>
          <GeoJSON
            key={`batas_rt-${rtFilter}`}
            data={lapisanMap.batas_rt as unknown as GeoJSON.GeoJsonObject}
            style={(feature) => {
              const color = getRtPolygonColor(feature?.properties?.RT);
              const featRt = parseRtNumber(feature?.properties?.RT);
              const isMatch = rtFilter === "semua" || featRt === rtFilter;
              if (!isMatch) {
                return {
                  color: "#cbd5e1",
                  weight: 1,
                  opacity: 0.3,
                  fillColor: "transparent",
                  fillOpacity: 0,
                };
              }
              return {
                color,
                weight: rtFilter === "semua" ? 2 : 3,
                opacity: 1,
                fillColor: color,
                fillOpacity: rtFilter === "semua" ? 0.14 : 0.22,
              };
            }}
          />
          {rtLabels
            .filter(
              (item) =>
                rtFilter === "semua" || parseRtNumber(item.label) === rtFilter
            )
            .map((item, idx) => (
              <Marker
                key={`rt-label-${idx}`}
                position={[item.lat, item.lng]}
                icon={createRtLabelIcon(item.label)}
                interactive={false}
              />
            ))}
        </>
      )}

      {layers.jalan && lapisanMap.jalan && (
        <GeoJSON
          key="jalan"
          data={lapisanMap.jalan as unknown as GeoJSON.GeoJsonObject}
          style={{
            color: "#f59e0b",
            weight: 2.5,
            opacity: 0.9,
          }}
        />
      )}

      {layers.fasum &&
        fasumList.map((f) => (
          <Marker
            key={`fasum-${f.id}`}
            position={[f.lat, f.lng]}
            icon={createFasumIcon(f.jenis, {
              isSelected: f.id === selectedFasumId,
            })}
            eventHandlers={{
              click: () => onSelectFasum?.(f),
            }}
          >
            <Popup>
              <div className="text-sm space-y-0.5">
                <p className="font-semibold text-slate-900 capitalize">{f.jenis}</p>
                {f.nama ? (
                  <p className="text-slate-600">{f.nama}</p>
                ) : (
                  <p className="text-slate-400 italic text-xs">Tanpa nama</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

      {layers.rumah &&
        rumahList.map((r) => (
          <Marker
            key={`rumah-${r.id}`}
            position={[r.lat, r.lng]}
            icon={
              rumahStyle === "ikon"
                ? createRumahHouseIcon(r.no_rumah, r.rt, {
                    isSelected: r.id === selectedRumahId,
                    placement: antiOverlap ? placements[r.id] ?? "right" : "right",
                  })
                : createRumahIcon(r.no_rumah, r.rt, r.id === selectedRumahId)
            }
            eventHandlers={{
              click: () => onSelectRumah?.(r),
            }}
          >
            <Popup>
              <div className="text-sm space-y-0.5">
                <p className="font-bold text-slate-900">
                  Rumah No. {formatNoRumah(r.no_rumah)}
                </p>
                {r.nama ? (
                  <p className="font-medium text-slate-800">{r.nama}</p>
                ) : null}
                <p className="text-slate-600">RT 00{r.rt}</p>
              </div>
            </Popup>
          </Marker>
        ))}
    </MapContainer>
  );
}
