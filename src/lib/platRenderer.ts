export const PLAT_W = 2362;
export const PLAT_H = 1063;
export const PLAT_K = PLAT_W / 756;

// Posisi diukur dari SVG Canva (koordinat 756 x 340):
// tengah x, garis dasar y, tinggi huruf, lebar contoh, lebar maksimum, font family
const L: Record<
  "nama" | "nomor" | "rt" | "rw",
  [number, number, number, string, number, number, "Plat" | "Angka"]
> = {
  nama: [455.7, 71, 45, "TUKIRAN", 264.5, 490, "Plat"],
  nomor: [311.4, 220.3, 92.5, "001", 201, 250, "Angka"],
  rt: [605, 152.5, 43, "RT 001", 177.7, 260, "Plat"],
  rw: [604, 221, 43, "RW  003", 212.3, 260, "Plat"],
};

export function teksPlat(
  c: CanvasRenderingContext2D,
  key: keyof typeof L,
  t: string
) {
  const [x, y, h, contoh, lebar, maks, fam] = L[key];
  const wt = fam === "Angka" ? "700 " : "";
  c.font = `${wt}100px ${fam}`;
  const size =
    (100 * h) / c.measureText(fam === "Angka" ? "0" : "H").actualBoundingBoxAscent;
  c.font = `${wt}${size}px ${fam}`;
  const sx = lebar / c.measureText(contoh).width;
  const w = c.measureText(t).width * sx;
  const fit = Math.min(1, maks / w);

  c.save();
  c.translate(x, y);
  c.scale(sx * fit, fit);
  c.textAlign = "center";
  c.lineJoin = "round";
  c.strokeStyle = "#d4af37";
  c.lineWidth = 3.6;
  c.strokeText(t, 0, 0);
  c.fillStyle = "#fffefb";
  c.fillText(t, 0, 0);
  c.restore();
}

export function drawPlatToCanvas(
  cv: HTMLCanvasElement,
  bg: HTMLImageElement,
  row: [string, string, string, string]
) {
  const [no, nama, rt, rw] = row;
  cv.width = PLAT_W;
  cv.height = PLAT_H;
  const c = cv.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, PLAT_W, PLAT_H);
  c.save();
  c.scale(PLAT_K, PLAT_H / 340);
  c.drawImage(bg, 0, 0, 756, 340);
  const p = (v: string) => v.padStart(3, "0");
  teksPlat(c, "nama", nama.toUpperCase());
  teksPlat(c, "nomor", p(no));
  teksPlat(c, "rt", `RT ${p(rt)}`);
  teksPlat(c, "rw", `RW  ${p(rw)}`);
  c.restore();
}

export function gambarPlat(
  bg: HTMLImageElement,
  row: [string, string, string, string]
): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  drawPlatToCanvas(cv, bg, row);
  return cv;
}

export async function loadPlatAssets(): Promise<HTMLImageElement> {
  const bg = new Image();
  bg.src = "/template_plat.svg";

  const fontPlat = new FontFace("Plat", "url(/fonts/plat.woff2)");
  const fontAngka = new FontFace("Angka", "url(/fonts/angka.woff2)", {
    weight: "700",
  });

  const [, loadedPlat, loadedAngka] = await Promise.all([
    bg.decode(),
    fontPlat.load(),
    fontAngka.load(),
  ]);

  document.fonts.add(loadedPlat);
  document.fonts.add(loadedAngka);
  return bg;
}
