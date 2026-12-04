// @ts-nocheck
/* =========================================================================
   Lernvideo-Tafel – Stifte auf Basis von Excalidraws eigener Stift-Technik
   (perfect-freehand, gleiche Glättung/Streamline/Kanten wie der Excalidraw-
   Freihandstift). Jeder Stift hat nur eigene Werte für Größe, Ausdünnung und
   Spitzen. Bleistift und Kreide füllen dieselbe glatte Form zusätzlich mit
   einer Körnung, der Textmarker ist durchscheinend und liegt unter der Schrift.
   ========================================================================= */

export type TafelPenId = "fueller" | "kuli" | "pinsel" | "blei" | "kreide" | "marker";

/** Welcher Stift gerade gewählt ist (setzt die App-Oberfläche, liest App.tsx beim Anlegen eines Strichs). */
/** null = Excalidraws eigener Stift (Kugelschreiber), unverändert. */
export const tafelPen: { current: TafelPenId | null } = { current: null };

export const isTafelPen = (el) => !!(el && el.type === "freedraw" && el.customData && el.customData.pen);
export const isTafelMarker = (el) => isTafelPen(el) && el.customData.pen === "marker";

/**
 * Einstellungen für perfect-freehand je Stift. `size` ist ein Faktor auf
 * Excalidraws `strokeWidth` (Excalidraws eigener Stift nutzt 4.25).
 * `taper` ist ein Faktor auf die Strichgröße (Länge der Spitze).
 */
export const TAFEL_PEN_STROKE: Record<Exclude<TafelPenId, "kuli">, { size: number; thinning: number; taperStart: number; taperEnd: number; streamline?: number; noPressure?: boolean }> = {
  // keine auslaufenden Spitzen: der Strich bleibt so lang, wie er geschrieben wurde
  fueller: { size: 4, thinning: 0.5, taperStart: 0, taperEnd: 0 },
  pinsel: { size: 7, thinning: 0.7, taperStart: 0, taperEnd: 0 },
  blei: { size: 3, thinning: 0.25, taperStart: 0, taperEnd: 0 },
  kreide: { size: 7, thinning: 0.1, taperStart: 0, taperEnd: 0 },
  marker: { size: 18, thinning: 0, taperStart: 0, taperEnd: 0, streamline: 0.5, noPressure: true },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rnd(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const hexRgb = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); const n = parseInt(h.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toRgb = (c) => { const m = /rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(c); return m ? [+m[1], +m[2], +m[3]] : /^#/.test(c) ? hexRgb(c) : [30, 30, 30]; };
const mixMemo = new Map();
function mixC(a, b, t) { const k = a + b + t; let v = mixMemo.get(k); if (!v) { const x = toRgb(a), y = toRgb(b); v = "rgb(" + x.map((c, i) => Math.round(c * (1 - t) + y[i] * t)).join(",") + ")"; mixMemo.set(k, v); } return v; }

/* ---------- Körnung (kachelbares Wertrauschen, binäre Dichten) ---------- */
function vnoise(size, cell, seed) { const g = Math.max(1, (size / cell) | 0), r = rnd(seed), G = new Float32Array(g * g); for (let i = 0; i < G.length; i++) G[i] = r(); const out = new Float32Array(size * size), sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) { const gy = y / cell, y0 = Math.floor(gy) % g, y1 = (y0 + 1) % g, fy = sm(gy - Math.floor(gy)); for (let x = 0; x < size; x++) { const gx = x / cell, x0 = Math.floor(gx) % g, x1 = (x0 + 1) % g, fx = sm(gx - Math.floor(gx));
    const a = G[y0 * g + x0], b = G[y0 * g + x1], c = G[y1 * g + x0], d = G[y1 * g + x1]; out[y * size + x] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy; } } return out; }
const TEXS = 128, NOISE = {};
function noiseField(kind) { if (NOISE[kind]) return NOISE[kind]; const L = kind === "blei" ? [[2, 0.5, 11], [4, 0.3, 12], [16, 0.2, 13]] : [[1, 0.18, 21], [3, 0.32, 22], [8, 0.3, 23], [32, 0.2, 24]];
  const f = new Float32Array(TEXS * TEXS); for (const [cell, wt, seed] of L) { const n = vnoise(TEXS, cell, seed); for (let i = 0; i < f.length; i++) f[i] += n[i] * wt; }
  return (NOISE[kind] = { f, sorted: Float32Array.from(f).sort() }); }
/* Abdeckung je Druckstufe: Bleistift = feine dunkle Körnung über grauem Grundton; Kreide = Körnung mit Lücken */
const COVER = { blei: [0.16, 0.22, 0.29, 0.36, 0.44], kreide: [0.5, 0.62, 0.72, 0.82, 0.9] }, BLEI_BASE = [0.74, 0.66, 0.57, 0.48, 0.39];
const tileMemo = new Map(), patMemo = new WeakMap();
function texTile(kind, color, level) { const key = kind + "|" + color + "|" + level; let c = tileMemo.get(key); if (c) return c; const { f, sorted } = noiseField(kind), thr = sorted[Math.floor((1 - COVER[kind][level]) * (sorted.length - 1))], [r, g, b] = toRgb(color);
  c = document.createElement("canvas"); c.width = c.height = TEXS; const x = c.getContext("2d"), im = x.createImageData(TEXS, TEXS);
  for (let i = 0; i < f.length; i++) { const o = i * 4; if (f[i] >= thr) { im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = b; im.data[o + 3] = 255; } }
  x.putImageData(im, 0, 0); tileMemo.set(key, c); return c; }
function texPat(ctx, kind, color, level) { let m = patMemo.get(ctx); if (!m) { m = new Map(); patMemo.set(ctx, m); } const key = kind + "|" + color + "|" + level; let p = m.get(key);
  if (!p) { p = ctx.createPattern(texTile(kind, color, level), "repeat"); try { p.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0])); } catch (e) {} m.set(key, p); } return p; }

/** Druckstufe 0..4 aus dem mittleren Druck des Strichs (Maus/ohne Druck: mittel). */
function levelOf(el) { const pr = el.pressures; if (el.simulatePressure || !pr || !pr.length) return 2; let s = 0; for (const p of pr) s += p; return clamp(Math.round(Math.pow(clamp(s / pr.length, 0, 1), 0.75) * 4), 0, 4); }

/**
 * Füllt die (glatte, von perfect-freehand erzeugte) Stiftform eines Tafel-Stifts.
 * Gibt `false` zurück, wenn der Stift normal (wie Excalidraw) einfarbig gefüllt werden soll.
 */
export function fillTafelPen(ctx: CanvasRenderingContext2D, el: any, path: Path2D, color: string, dark: boolean): boolean {
  const pen = el.customData.pen;
  if (pen === "marker") { ctx.save(); ctx.globalAlpha *= dark ? 0.45 : 0.38; ctx.fillStyle = el.strokeColor; /* Leuchtfarbe auch im Dunkelmodus nicht umkehren */ ctx.fill(path); ctx.restore(); return true; }
  if (pen === "blei") { const lv = levelOf(el), bg = dark ? "#121212" : "#ffffff"; ctx.save(); ctx.fillStyle = mixC(color, bg, BLEI_BASE[lv]); ctx.fill(path); ctx.fillStyle = texPat(ctx, "blei", mixC(color, bg, 0.2), lv); ctx.fill(path); ctx.restore(); return true; }
  if (pen === "kreide") { const lv = levelOf(el); ctx.save(); ctx.fillStyle = texPat(ctx, "kreide", color, lv); ctx.fill(path); ctx.restore(); return true; }
  return false;
}

/* ---------- Papier (Hintergründe wie in der alten App) ---------- */
/** [id, Name, Hintergrundfarbe]. Die Farbe kennzeichnet zugleich das Papier (wird mit der Szene gespeichert). */
export const TAFEL_PAPERS = [
  ["kariert", "Kariert", "#fefefe"],
  ["liniert", "Liniert", "#fefeff"],
  ["punkte", "Punkte", "#fffeff"],
  ["blanko", "Blanko", "#ffffff"],
  ["whiteboard", "Whiteboard", "#fbfbf9"],
  ["tafel", "Tafel", "#23362d"],
] as const;
export type TafelPaperId = (typeof TAFEL_PAPERS)[number][0];
export const paperOfBackground = (bg: string | undefined): TafelPaperId | null =>
  (TAFEL_PAPERS.find((p) => p[2] === (bg || "").toLowerCase())?.[0] as TafelPaperId) ?? null;

/** Zeichnet Karos, Linien oder Punkte. `ctx` ist bereits mit dem Zoom skaliert; w/h in Szenen-Einheiten. */
export function drawTafelPaper(ctx: CanvasRenderingContext2D, bg: string, scrollX: number, scrollY: number, zoom: number, w: number, h: number, dark: boolean) {
  const paper = paperOfBackground(bg);
  if (paper !== "kariert" && paper !== "liniert" && paper !== "punkte") return;
  const g = 28, gy = paper === "liniert" ? g * 1.3 : g;
  if (g * zoom < 5) return; // weit herausgezoomt: kein Muster (zu dicht)
  const ox = (scrollX % g) - g, oy = (scrollY % gy) - gy;
  ctx.save();
  ctx.strokeStyle = dark ? "rgba(225,225,235,.13)" : "rgba(30,30,40,.13)";
  ctx.fillStyle = dark ? "rgba(225,225,235,.3)" : "rgba(30,30,40,.28)";
  ctx.lineWidth = Math.max(0.8, 0.6 / zoom);
  if (paper === "punkte") {
    const r = 1.1;
    for (let x = ox; x < w + g; x += g) for (let y = oy; y < h + g; y += g) ctx.fillRect(x - r, y - r, r * 2, r * 2);
  } else {
    ctx.beginPath();
    if (paper === "kariert") for (let x = ox; x < w + g; x += g) { ctx.moveTo(x, oy - gy); ctx.lineTo(x, h + gy); }
    for (let y = oy; y < h + gy; y += gy) { ctx.moveTo(ox - g, y); ctx.lineTo(w + g, y); }
    ctx.stroke();
  }
  ctx.restore();
}
