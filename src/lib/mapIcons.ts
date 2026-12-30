import L from "leaflet";
import { RT_COLORS, formatNoRumah } from "@/types/peta";

export type LabelPlacement = "right" | "left" | "top" | "bottom";

export function createRumahHouseIcon(
  noRumah: number,
  rt: number,
  options?: {
    isSelected?: boolean;
    isEditing?: boolean;
    dimmed?: boolean;
    placement?: LabelPlacement;
  }
) {
  const color = RT_COLORS[rt] ?? "#334155";
  const placement = options?.placement ?? "right";
  const opacity = options?.dimmed ? "opacity:0.35;" : "";
  const halo = options?.isEditing
    ? "filter:drop-shadow(0 0 2px #ef4444) drop-shadow(0 0 2px #ef4444);"
    : options?.isSelected
    ? "filter:drop-shadow(0 0 3px #facc15) drop-shadow(0 0 2px #facc15);"
    : "filter:drop-shadow(0 1px 1.5px rgba(0,0,0,0.6));";

  const houseSvg = `<svg viewBox="0 0 20 20" width="14" height="14" style="display:block;flex-shrink:0;${halo}"><path d="M10 2L2 9h2.5v8.5h3.8v-5h3.4v5h3.8V9H18L10 2z" fill="${color}" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

  const textStyle = `color:${color};font-size:10.5px;font-weight:800;line-height:1;white-space:nowrap;text-shadow:-1.5px -1.5px 0 #fff,1.5px -1.5px 0 #fff,-1.5px 1.5px 0 #fff,1.5px 1.5px 0 #fff,0 -1.5px 0 #fff,0 1.5px 0 #fff,-1.5px 0 0 #fff,1.5px 0 0 #fff;`;
  const labelSpan = `<span style="${textStyle}">${formatNoRumah(noRumah)}</span>`;

  let posStyle = "left:15px;top:1px;";
  if (placement === "left") posStyle = "right:15px;top:1px;";
  else if (placement === "top") posStyle = "left:-6px;bottom:15px;";
  else if (placement === "bottom") posStyle = "left:-6px;top:15px;";

  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:14px;height:14px;${opacity}">${houseSvg}<div style="position:absolute;${posStyle}pointer-events:none;">${labelSpan}</div></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
}

export function computeLabelPlacements(
  map: L.Map,
  points: Array<{ id: number; lat: number; lng: number }>,
  obstacles: Array<{ lat: number; lng: number }> = []
): Record<number, LabelPlacement> {
  const placed: Box[] = [];
  const result: Record<number, LabelPlacement> = {};
  const labelW = 24;
  const labelH = 12;

  for (const obs of obstacles) {
    const p = map.latLngToContainerPoint([obs.lat, obs.lng]);
    // Kotak ikon fasum (18x18 di sekitar titik)
    placed.push({ x1: p.x - 9, y1: p.y - 9, x2: p.x + 9, y2: p.y + 9 });
  }

  for (const pt of points) {
    const p = map.latLngToContainerPoint([pt.lat, pt.lng]);
    // Kotak ikon rumah (14x14 di sekitar titik)
    placed.push({ x1: p.x - 7, y1: p.y - 7, x2: p.x + 7, y2: p.y + 7 });
  }

  for (const pt of points) {
    const p = map.latLngToContainerPoint([pt.lat, pt.lng]);
    const candidates: Array<{ dir: LabelPlacement; box: Box }> = [
      {
        dir: "right",
        box: { x1: p.x + 8, y1: p.y - 6, x2: p.x + 8 + labelW, y2: p.y + 6 },
      },
      {
        dir: "left",
        box: { x1: p.x - 8 - labelW, y1: p.y - 6, x2: p.x - 8, y2: p.y + 6 },
      },
      {
        dir: "top",
        box: {
          x1: p.x - labelW / 2,
          y1: p.y - 8 - labelH,
          x2: p.x + labelW / 2,
          y2: p.y - 8,
        },
      },
      {
        dir: "bottom",
        box: {
          x1: p.x - labelW / 2,
          y1: p.y + 8,
          x2: p.x + labelW / 2,
          y2: p.y + 8 + labelH,
        },
      },
    ];

    let chosen: LabelPlacement = "right";
    let chosenBox = candidates[0].box;

    for (const c of candidates) {
      if (!placed.some((existing) => boxesOverlap(c.box, existing))) {
        chosen = c.dir;
        chosenBox = c.box;
        break;
      }
    }

    placed.push(chosenBox);
    result[pt.id] = chosen;
  }

  return result;
}

interface FasumVisual {
  bg: string;
  svg: string;
}

const FASUM_VISUALS: Array<{ match: string[]; visual: FasumVisual }> = [
  {
    match: ["masjid", "mushola", "musala"],
    visual: {
      bg: "#059669",
      // Kubah masjid + bulan sabit sederhana
      svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v2"/><path d="M7 11c0-3 2.2-5 5-5s5 2 5 5"/><path d="M5 11h14v9H5z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/></svg>`,
    },
  },
  {
    match: ["bak", "air", "tandon", "sumur"],
    visual: {
      bg: "#0284c7",
      // Penampungan air / tetesan air dalam bak
      svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z"/><path d="M4 12c2.5-1.5 5.5 1.5 8 0s5.5-1.5 8 0"/><path d="M3 7h18"/></svg>`,
    },
  },
  {
    match: ["pos", "kamling", "ronda"],
    visual: {
      bg: "#d97706",
      // Perisai keamanan / pos kamling
      svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z"/><path d="M9.5 12l1.8 1.8 3.7-3.8"/></svg>`,
    },
  },
  {
    match: ["balai", "kantor", "aula", "pendopo"],
    visual: {
      bg: "#4f46e5",
      // Gedung balai dusun
      svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-6 9 6"/><path d="M5 10v10h14V10"/><path d="M9 20v-5h6v5"/></svg>`,
    },
  },
  {
    match: ["tower", "bts", "sinyal", "menara"],
    visual: {
      bg: "#e11d48",
      // Menara / tower sinyal
      svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10v11"/><path d="M8 21l4-11 4 11"/><path d="M8.5 10a5 5 0 0 1 7 0"/><path d="M5.5 7a9 9 0 0 1 13 0"/><circle cx="12" cy="10" r="1" fill="currentColor"/></svg>`,
    },
  },
];

const DEFAULT_FASUM_VISUAL: FasumVisual = {
  bg: "#dc2626",
  svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>`,
};

export function createFasumIcon(
  jenis: string,
  options?: { isSelected?: boolean; isEditing?: boolean; dimmed?: boolean }
) {
  const lower = jenis.toLowerCase();
  const matched =
    FASUM_VISUALS.find((entry) => entry.match.some((kw) => lower.includes(kw)))
      ?.visual ?? DEFAULT_FASUM_VISUAL;

  const ring = options?.isEditing
    ? "box-shadow: 0 0 0 3px #ef4444;"
    : options?.isSelected
    ? "box-shadow: 0 0 0 3px #facc15;"
    : "box-shadow: 0 2px 5px rgba(0,0,0,0.4);";
  const opacity = options?.dimmed ? "opacity:0.35;" : "";

  return L.divIcon({
    className: "",
    html: `<div title="${jenis}" style="background:${matched.bg};color:#fff;width:18px;height:18px;border-radius:5px;border:1.5px solid #fff;display:flex;align-items:center;justify-content:center;${ring}${opacity}"><div style="width:11px;height:11px;display:flex;align-items:center;justify-content:center;">${matched.svg}</div></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}
