import L from "leaflet";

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
    html: `<div title="${jenis}" style="background:${matched.bg};color:#fff;width:26px;height:26px;border-radius:8px;border:2px solid #fff;display:flex;align-items:center;justify-content:center;${ring}${opacity}">${matched.svg}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
