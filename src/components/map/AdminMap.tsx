"use client";

import { useEffect, useMemo, useRef } from "react";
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
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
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
  parseRtNumber,
} from "@/types/peta";

export type PickMode = "none" | "rumah" | "fasum";
export type AdminBasemapMode = "osm" | "satelit";

interface AdminMapProps {
  rumahList: RumahAdmin[];
  fasumList: Fasum[];
  lapisanMap: Partial<Record<LapisanKode, GeoJSONData>>;
  basemap: AdminBasemapMode;
  zoomSensitivity: ZoomSensitivity;
  selectedRumahId: number | null;
  selectedFasumId: number | null;
  editingRumahId: number | null;
  editingFasumId: number | null;
  editingLayer: LapisanKode | null;
  rtEditScope: string; // "shared" atau nama RT spesifik mis. "RT 1"
  rtFilter: number | "semua";
  pickMode: PickMode;
  draftCoords: { lat: number; lng: number } | null;
  onPickLocation: (lat: number, lng: number) => void;
  onSelectRumah: (rumah: RumahAdmin) => void;
  onSelectFasum: (fasum: Fasum) => void;
  onRegisterLayerExporter?: (exporter: (() => GeoJSONData | null) | null) => void;
}

const DEFAULT_CENTER: [number, number] = [-8.1285, 110.6745];
const DEFAULT_ZOOM = 16;

function updateMatchingLatLngs(
  latlngs: unknown,
  oldPt: L.LatLng,
  newPt: L.LatLng,
  epsilon = 1e-5
): boolean {
  if (!Array.isArray(latlngs)) return false;
  let changed = false;
  for (let i = 0; i < latlngs.length; i++) {
    const item = latlngs[i];
    if (Array.isArray(item)) {
      if (updateMatchingLatLngs(item, oldPt, newPt, epsilon)) {
        changed = true;
      }
    } else if (item && typeof item === "object" && "lat" in item && "lng" in item) {
      const pt = item as L.LatLng;
      if (
        Math.abs(pt.lat - oldPt.lat) < epsilon &&
        Math.abs(pt.lng - oldPt.lng) < epsilon
      ) {
        latlngs[i] = L.latLng(newPt.lat, newPt.lng);
        changed = true;
      }
    }
  }
  return changed;
}

function MapEvents({
  pickMode,
  onPickLocation,
}: {
  pickMode: PickMode;
  onPickLocation: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (pickMode !== "none") {
        onPickLocation(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

function GeomanLayerEditor({
  editingLayer,
  rtEditScope,
  geojsonData,
  onRegisterLayerExporter,
}: {
  editingLayer: LapisanKode | null;
  rtEditScope: string;
  geojsonData?: GeoJSONData;
  onRegisterLayerExporter?: (exporter: (() => GeoJSONData | null) | null) => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!editingLayer || !geojsonData) {
      onRegisterLayerExporter?.(null);
      return;
    }

    const isIndividualRt =
      editingLayer === "batas_rt" && rtEditScope !== "shared";
    const isSharedRt = editingLayer === "batas_rt" && rtEditScope === "shared";

    const editGroup = new L.FeatureGroup();
    const untouchedFeatures: GeoJSONData["features"] = [];

    L.geoJSON(geojsonData as unknown as GeoJSON.GeoJsonObject, {
      style: (feature) => {
        if (editingLayer === "jalan") {
          return { color: "#ea580c", weight: 4, opacity: 0.95 };
        }
        if (editingLayer === "batas_rt") {
          const color = getRtPolygonColor(feature?.properties?.RT);
          return { color, weight: 2.5, fillColor: color, fillOpacity: 0.2 };
        }
        return { color: "#0f172a", weight: 3, fillOpacity: 0.1 };
      },
      onEachFeature: (feature, layer) => {
        const rtName =
          typeof feature.properties?.RT === "string" ? feature.properties.RT : "";

        if (isIndividualRt && rtName !== rtEditScope) {
          if (feature.geometry) {
            untouchedFeatures.push({
              type: "Feature",
              properties: feature.properties ?? {},
              geometry: feature.geometry as { type: string; coordinates: unknown },
            });
          }
          return;
        }

        (layer as L.Layer & { feature?: unknown }).feature = {
          type: "Feature",
          properties: feature.properties ?? {},
          geometry: feature.geometry,
        };

        // Mode bersinggungan untuk batas RT: geser vertex yang sama di RT sebelah
        if (isSharedRt) {
          let dragStartPt: L.LatLng | null = null;
          layer.on("pm:markerdragstart", (ev: unknown) => {
            const markerEvent = ev as { markerEvent?: { target?: L.Marker } };
            const latlng = markerEvent.markerEvent?.target?.getLatLng();
            if (latlng) {
              dragStartPt = L.latLng(latlng.lat, latlng.lng);
            }
          });

          layer.on("pm:markerdragend", (ev: unknown) => {
            if (!dragStartPt) return;
            const markerEvent = ev as { markerEvent?: { target?: L.Marker } };
            const newPt = markerEvent.markerEvent?.target?.getLatLng();
            if (!newPt) return;

            const oldPt = dragStartPt;
            dragStartPt = null;

            editGroup.eachLayer((other) => {
              if (other === layer) return;
              const poly = other as L.Polygon & {
                pm?: { disable: () => void; enable: () => void };
              };
              if (typeof poly.getLatLngs === "function") {
                const latlngs = poly.getLatLngs();
                if (updateMatchingLatLngs(latlngs, oldPt, newPt)) {
                  poly.setLatLngs(latlngs);
                  if (poly.pm) {
                    poly.pm.disable();
                    poly.pm.enable();
                  }
                }
              }
            });
          });
        }

        editGroup.addLayer(layer);
      },
    });

    editGroup.addTo(map);

    const isRoad = editingLayer === "jalan";
    map.pm.setGlobalOptions({
      layerGroup: editGroup,
      snappable: true,
      snapDistance: 15,
    });

    map.pm.addControls({
      position: "topleft",
      drawMarker: false,
      drawCircleMarker: false,
      drawCircle: false,
      drawRectangle: false,
      drawText: false,
      cutPolygon: false,
      rotateMode: false,
      drawPolyline: isRoad,
      drawPolygon: !isRoad && !isIndividualRt,
      editMode: true,
      dragMode: !isSharedRt,
      removalMode: true,
    });

    // Aktifkan edit HANYA pada layer di dalam editGroup (bukan lapisan referensi)
    editGroup.eachLayer((layer) => {
      const lWithPm = layer as L.Layer & {
        pm?: { enable: (opts?: Record<string, unknown>) => void };
      };
      lWithPm.pm?.enable({
        snappable: true,
        snapDistance: 15,
      });
    });

    onRegisterLayerExporter?.(() => {
      const editedFeatures: GeoJSONData["features"] = [];
      editGroup.eachLayer((layer) => {
        const lWithGeo = layer as L.Layer & {
          toGeoJSON?: () => {
            type: "Feature";
            properties?: Record<string, unknown> | null;
            geometry: { type: string; coordinates: unknown } | null;
          };
          feature?: { properties?: Record<string, unknown> | null };
        };
        if (typeof lWithGeo.toGeoJSON === "function") {
          const exported = lWithGeo.toGeoJSON();
          if (exported && exported.geometry) {
            editedFeatures.push({
              type: "Feature",
              properties:
                lWithGeo.feature?.properties ?? exported.properties ?? {},
              geometry: exported.geometry,
            });
          }
        }
      });

      return {
        type: "FeatureCollection",
        features: [...untouchedFeatures, ...editedFeatures],
      };
    });

    return () => {
      onRegisterLayerExporter?.(null);
      map.pm.disableGlobalEditMode();
      map.pm.disableGlobalDragMode();
      map.pm.disableGlobalRemovalMode();
      map.pm.disableDraw();
      map.pm.removeControls();
      map.removeLayer(editGroup);
    };
  }, [editingLayer, rtEditScope, geojsonData, map, onRegisterLayerExporter]);

  return null;
}

function AdminMapController({
  batasLuar,
  batasRt,
  rtFilter,
  zoomSensitivity,
  rumahList,
  fasumList,
  selectedRumahId,
  selectedFasumId,
}: {
  batasLuar?: GeoJSONData;
  batasRt?: GeoJSONData;
  rtFilter: number | "semua";
  zoomSensitivity: ZoomSensitivity;
  rumahList: RumahAdmin[];
  fasumList: Fasum[];
  selectedRumahId: number | null;
  selectedFasumId: number | null;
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
  const prevRtFilterRef = useRef<number | "semua">(rtFilter);
  const fittedRef = useRef(false);

  useEffect(() => {
    const rtChanged = prevRtFilterRef.current !== rtFilter;
    prevRtFilterRef.current = rtFilter;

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
            fittedRef.current = true;
            return;
          }
        } catch {
          // Abaikan jika geometri tidak valid
        }
      }
    }

    if ((fittedRef.current && !rtChanged) || !batasLuar || !batasLuar.features?.length) {
      return;
    }
    try {
      const bounds = L.geoJSON(batasLuar as unknown as GeoJSON.GeoJsonObject).getBounds();
      if (bounds.isValid()) {
        if (rtChanged) {
          map.flyToBounds(bounds, { padding: [24, 24], duration: 0.6 });
        } else {
          map.fitBounds(bounds, { padding: [24, 24] });
        }
        fittedRef.current = true;
      }
    } catch {
      // Abaikan jika geometri tidak valid
    }
  }, [batasLuar, batasRt, rtFilter, map]);

  useEffect(() => {
    if (selectedRumahId === null) return;
    const target = rumahList.find((r) => r.id === selectedRumahId);
    if (target) {
      map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 18), {
        duration: 0.6,
      });
    }
  }, [selectedRumahId, rumahList, map]);

  useEffect(() => {
    if (selectedFasumId === null) return;
    const target = fasumList.find((f) => f.id === selectedFasumId);
    if (target) {
      map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 18), {
        duration: 0.6,
      });
    }
  }, [selectedFasumId, fasumList, map]);

  return null;
}

function createRumahIcon(
  noRumah: number,
  rt: number,
  isSelected: boolean,
  isEditing: boolean,
  dimmed: boolean
) {
  const color = RT_COLORS[rt] ?? "#334155";
  const ring = isEditing
    ? "box-shadow: 0 0 0 3px #ef4444, 0 2px 6px rgba(0,0,0,0.45);"
    : isSelected
    ? "box-shadow: 0 0 0 3px #facc15, 0 2px 6px rgba(0,0,0,0.45);"
    : "box-shadow: 0 1px 4px rgba(0,0,0,0.4);";
  const opacity = dimmed ? "opacity:0.35;" : "";
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;font-size:10px;font-weight:700;line-height:1;padding:3px 5px;border-radius:9999px;border:1.5px solid #fff;white-space:nowrap;text-align:center;${ring}${opacity}">${formatNoRumah(noRumah)}</div>`,
    iconSize: [32, 18],
    iconAnchor: [16, 9],
  });
}

function createDraftIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="background:#ef4444;color:#fff;font-size:11px;font-weight:700;width:24px;height:24px;border-radius:9999px;border:2.5px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px rgba(239,68,68,0.35);">+</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createRtLabelIcon(label: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:rgba(255,255,255,0.85);color:#0f172a;font-size:11px;font-weight:700;padding:2px 6px;border-radius:4px;border:1px solid rgba(15,23,42,0.2);white-space:nowrap;">${label}</div>`,
    iconSize: [70, 20],
    iconAnchor: [35, 10],
  });
}

export default function AdminMap({
  rumahList,
  fasumList,
  lapisanMap,
  basemap,
  zoomSensitivity,
  selectedRumahId,
  selectedFasumId,
  editingRumahId,
  editingFasumId,
  editingLayer,
  rtEditScope,
  rtFilter,
  pickMode,
  draftCoords,
  onPickLocation,
  onSelectRumah,
  onSelectFasum,
  onRegisterLayerExporter,
}: AdminMapProps) {
  const draftIcon = useMemo(() => createDraftIcon(), []);
  const isEditingAnyLayer = editingLayer !== null;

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
        // Abaikan fitur tidak valid
      }
    }
    return items;
  }, [lapisanMap.batas_rt]);

  // Saat mode edit individual RT, tampilkan poligon RT lain sebagai referensi non-interaktif
  const referenceBatasRt = useMemo(() => {
    if (
      editingLayer !== "batas_rt" ||
      rtEditScope === "shared" ||
      !lapisanMap.batas_rt
    ) {
      return null;
    }
    return {
      type: "FeatureCollection" as const,
      features: lapisanMap.batas_rt.features.filter(
        (f) => f.properties?.RT !== rtEditScope
      ),
    };
  }, [editingLayer, rtEditScope, lapisanMap.batas_rt]);

  return (
    <div className={`h-full w-full ${pickMode !== "none" ? "cursor-crosshair" : ""}`}>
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

        <MapEvents pickMode={pickMode} onPickLocation={onPickLocation} />

        <AdminMapController
          batasLuar={lapisanMap.batas_luar}
          batasRt={lapisanMap.batas_rt}
          rtFilter={rtFilter}
          zoomSensitivity={zoomSensitivity}
          rumahList={rumahList}
          fasumList={fasumList}
          selectedRumahId={selectedRumahId}
          selectedFasumId={selectedFasumId}
        />

        <GeomanLayerEditor
          editingLayer={editingLayer}
          rtEditScope={rtEditScope}
          geojsonData={editingLayer ? lapisanMap[editingLayer] : undefined}
          onRegisterLayerExporter={onRegisterLayerExporter}
        />

        {/* Lapisan referensi (pmIgnore agar vertex tidak aktif saat edit lapisan lain) */}
        {editingLayer !== "batas_luar" && lapisanMap.batas_luar && (
          <GeoJSON
            key={`batas_luar-${isEditingAnyLayer}-${JSON.stringify(lapisanMap.batas_luar).length}`}
            data={lapisanMap.batas_luar as unknown as GeoJSON.GeoJsonObject}
            interactive={!isEditingAnyLayer}
            pmIgnore={true}
            style={{
              color: "#0f172a",
              weight: isEditingAnyLayer ? 1.5 : 2.5,
              opacity: isEditingAnyLayer ? 0.35 : 1,
              dashArray: "6 4",
              fillOpacity: isEditingAnyLayer ? 0 : 0.03,
            }}
          />
        )}

        {editingLayer !== "batas_rt" && editingLayer !== "jalan" && lapisanMap.batas_rt && (
          <>
            <GeoJSON
              key={`batas_rt-${isEditingAnyLayer}-${rtFilter}-${JSON.stringify(lapisanMap.batas_rt).length}`}
              data={lapisanMap.batas_rt as unknown as GeoJSON.GeoJsonObject}
              interactive={!isEditingAnyLayer}
              pmIgnore={true}
              style={(feature) => {
                const color = getRtPolygonColor(feature?.properties?.RT);
                const featRt = parseRtNumber(feature?.properties?.RT);
                const isMatch = rtFilter === "semua" || featRt === rtFilter;
                if (!isMatch && !isEditingAnyLayer) {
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
                  weight: isEditingAnyLayer ? 1 : rtFilter === "semua" ? 2 : 3,
                  opacity: isEditingAnyLayer ? 0.25 : 1,
                  fillColor: color,
                  fillOpacity: isEditingAnyLayer
                    ? 0.02
                    : rtFilter === "semua"
                    ? 0.14
                    : 0.22,
                };
              }}
            />
            {!isEditingAnyLayer &&
              rtLabels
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

        {referenceBatasRt && referenceBatasRt.features.length > 0 && (
          <GeoJSON
            key={`ref-rt-${rtEditScope}`}
            data={referenceBatasRt as unknown as GeoJSON.GeoJsonObject}
            interactive={false}
            pmIgnore={true}
            style={{
              color: "#64748b",
              weight: 1.5,
              dashArray: "4 4",
              fillOpacity: 0.05,
            }}
          />
        )}

        {editingLayer !== "jalan" && editingLayer !== "batas_rt" && editingLayer !== "batas_luar" && lapisanMap.jalan && (
          <GeoJSON
            key={`jalan-${isEditingAnyLayer}-${JSON.stringify(lapisanMap.jalan).length}`}
            data={lapisanMap.jalan as unknown as GeoJSON.GeoJsonObject}
            interactive={!isEditingAnyLayer}
            pmIgnore={true}
            style={{
              color: "#f59e0b",
              weight: 2.5,
              opacity: isEditingAnyLayer ? 0.35 : 0.9,
            }}
          />
        )}

        {!isEditingAnyLayer &&
          fasumList.map((f) => {
          const isEditing = f.id === editingFasumId;
          const pos: [number, number] =
            isEditing && draftCoords ? [draftCoords.lat, draftCoords.lng] : [f.lat, f.lng];
          return (
            <Marker
              key={`fasum-${f.id}`}
              position={pos}
              interactive={!isEditingAnyLayer}
              draggable={isEditing}
              icon={createFasumIcon(f.jenis, {
                isSelected: f.id === selectedFasumId,
                isEditing,
                dimmed: isEditingAnyLayer,
              })}
              eventHandlers={{
                click: () => onSelectFasum(f),
                dragend: (e) => {
                  const marker = e.target as L.Marker;
                  const latLng = marker.getLatLng();
                  onPickLocation(latLng.lat, latLng.lng);
                },
              }}
            >
              <Popup>
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold text-slate-900 capitalize">{f.jenis}</p>
                  <p className="text-slate-600">{f.nama ?? "Tanpa nama"}</p>
                  {isEditing ? (
                    <p className="text-xs text-red-600 font-medium">
                      Geser pin ini untuk memindahkan titik
                    </p>
                  ) : null}
                </div>
              </Popup>
            </Marker>
          );
        })}

        {!isEditingAnyLayer &&
          rumahList.map((r) => {
          const isEditing = r.id === editingRumahId;
          const pos: [number, number] =
            isEditing && draftCoords ? [draftCoords.lat, draftCoords.lng] : [r.lat, r.lng];
          return (
            <Marker
              key={`rumah-${r.id}`}
              position={pos}
              interactive={!isEditingAnyLayer}
              draggable={isEditing}
              icon={createRumahIcon(
                r.no_rumah,
                r.rt,
                r.id === selectedRumahId,
                isEditing,
                isEditingAnyLayer
              )}
              eventHandlers={{
                click: () => onSelectRumah(r),
                dragend: (e) => {
                  const marker = e.target as L.Marker;
                  const latLng = marker.getLatLng();
                  onPickLocation(latLng.lat, latLng.lng);
                },
              }}
            >
              <Popup>
                <div className="text-sm space-y-0.5">
                  <p className="font-bold text-slate-900">
                    No. {formatNoRumah(r.no_rumah)} &mdash; {r.nama}
                  </p>
                  <p className="text-slate-600">RT 00{r.rt}</p>
                  {isEditing ? (
                    <p className="text-xs text-red-600 font-medium">
                      Geser pin ini untuk memindahkan titik
                    </p>
                  ) : null}
                </div>
              </Popup>
            </Marker>
          );
        })}

        {pickMode !== "none" &&
          editingRumahId === null &&
          editingFasumId === null &&
          draftCoords && (
            <Marker position={[draftCoords.lat, draftCoords.lng]} icon={draftIcon}>
              <Popup>Titik baru dipilih</Popup>
            </Marker>
          )}
      </MapContainer>
    </div>
  );
}
