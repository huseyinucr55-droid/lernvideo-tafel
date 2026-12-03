// Lernvideo-Tafel: iPad-Gesten.
// - 2 Finger kurz tippen = Rückgängig, 3 Finger = Wiederholen (nur echte, bewusste Tipps)
// - Durchkritzeln mit einem Stift löscht, was darunter liegt (Rückgängig holt es zurück)
import { useEffect, useRef, useState } from "react";

import { CaptureUpdateAction, useExcalidrawAPI } from "@excalidraw/excalidraw";

import "./TafelGesten.scss";

type Pt = [number, number];

/* ---------- Durchkritzeln erkennen (aus der bisherigen App übernommen) ---------- */
export const isScribble = (P: Pt[], w: number) => {
  if (P.length < 12) {
    return false;
  }
  let len = 0;
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (i) {
      len += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    }
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
    mx += p[0];
    my += p[1];
  }
  const diag = Math.hypot(x1 - x0, y1 - y0);
  if (diag < 6 || len < diag * 3) {
    return false;
  }
  mx /= P.length;
  my /= P.length;
  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  for (const p of P) {
    const dx = p[0] - mx;
    const dy = p[1] - my;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  const th = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const pr = P.map((p) => (p[0] - mx) * ux + (p[1] - my) * uy);
  const ext = Math.max(...pr) - Math.min(...pr);
  const h = Math.max(3, w, ext * 0.16);
  let dir = 0;
  let hi = pr[0];
  let lo = pr[0];
  let e = 0;
  let rev = 0;
  for (const v of pr) {
    if (dir === 0) {
      hi = Math.max(hi, v);
      lo = Math.min(lo, v);
      if (hi - v > h) {
        dir = -1;
        e = v;
      } else if (v - lo > h) {
        dir = 1;
        e = v;
      }
    } else if (dir > 0) {
      if (v > e) {
        e = v;
      } else if (e - v > h) {
        rev++;
        dir = -1;
        e = v;
      }
    } else if (v < e) {
      e = v;
    } else if (v - e > h) {
      rev++;
      dir = 1;
      e = v;
    }
  }
  return rev >= 3;
};

const hull = (P: Pt[]): Pt[] => {
  const pts = P.map((p) => [p[0], p[1]] as Pt).sort(
    (a, b) => a[0] - b[0] || a[1] - b[1],
  );
  if (pts.length < 3) {
    return pts;
  }
  const cr = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [];
  const up: Pt[] = [];
  for (const p of pts) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) {
      lo.pop();
    }
    lo.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) {
      up.pop();
    }
    up.push(p);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
};
const inPoly = (x: number, y: number, H: Pt[]) => {
  let c = false;
  for (let i = 0, j = H.length - 1; i < H.length; j = i++) {
    if (
      H[i][1] > y !== H[j][1] > y &&
      x < ((H[j][0] - H[i][0]) * (y - H[i][1])) / (H[j][1] - H[i][1]) + H[i][0]
    ) {
      c = !c;
    }
  }
  return c;
};
const dPS = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const absPts = (el: any): Pt[] =>
  (el.points || []).map((p: number[]) => [el.x + p[0], el.y + p[1]] as Pt);
const box = (el: any) => {
  if (el.type === "freedraw" || el.type === "line" || el.type === "arrow") {
    const P = absPts(el);
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (const p of P) {
      x0 = Math.min(x0, p[0]);
      y0 = Math.min(y0, p[1]);
      x1 = Math.max(x1, p[0]);
      y1 = Math.max(y1, p[1]);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  return { x: el.x, y: el.y, w: el.width, h: el.height };
};

/** Welche Elemente liegen unter dem Gekritzel? (großzügig wie in der bisherigen App) */
export const scribbleTargets = (s: any, elements: readonly any[]) => {
  const P = absPts(s);
  const w = (s.strokeWidth || 1) * 4;
  if (!isScribble(P, w)) {
    return null;
  }
  const H = hull(P);
  const m = Math.max(4, w * 2);
  const sb = box(s);
  const inside = (x: number, y: number) => {
    if (inPoly(x, y, H)) {
      return true;
    }
    for (let i = 0; i < H.length; i++) {
      if (dPS([x, y], H[i], H[(i + 1) % H.length]) < m) {
        return true;
      }
    }
    return false;
  };
  const overlapFrac = (b: { x: number; y: number; w: number; h: number }) => {
    const ox = Math.max(0, Math.min(b.x + b.w, sb.x + sb.w) - Math.max(b.x, sb.x));
    const oy = Math.max(0, Math.min(b.y + b.h, sb.y + sb.h) - Math.max(b.y, sb.y));
    return (ox * oy) / Math.max(1, b.w * b.h);
  };
  const out = elements.filter((e) => {
    if (e.isDeleted || e.id === s.id || e.locked) {
      return false;
    }
    const eb = box(e);
    if (
      eb.x > sb.x + sb.w + m ||
      eb.x + eb.w < sb.x - m ||
      eb.y > sb.y + sb.h + m ||
      eb.y + eb.h < sb.y - m
    ) {
      return false;
    }
    if (e.type === "freedraw" || e.type === "line" || e.type === "arrow") {
      const Q = absPts(e);
      let n = 0;
      for (const q of Q) {
        if (inside(q[0], q[1])) {
          n++;
        }
      }
      return (
        n >= Q.length * 0.45 || (n >= Q.length * 0.25 && overlapFrac(eb) >= 0.6)
      );
    }
    return inside(eb.x + eb.w / 2, eb.y + eb.h / 2) && overlapFrac(eb) >= 0.5;
  });
  return out.length ? out : null;
};

const bump = (e: any) => ({
  ...e,
  isDeleted: true,
  version: e.version + 1,
  versionNonce: (Math.random() * 2 ** 31) | 0,
  updated: Date.now(),
});

const KEY = "lernvideo-tafel-gesten";
type GestenSettings = { tapUndo: boolean; scribble: boolean };
const loadSettings = (): GestenSettings => {
  try {
    return { tapUndo: true, scribble: true, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { tapUndo: true, scribble: true };
  }
};
export const gestenSettings = loadSettings();
export const saveGestenSettings = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(gestenSettings));
  } catch {}
};

const sendKey = (redo: boolean) => {
  const ev = new KeyboardEvent("keydown", {
    key: redo ? "Z" : "z",
    code: "KeyZ",
    ctrlKey: true,
    metaKey: true,
    shiftKey: redo,
    bubbles: true,
    cancelable: true,
  });
  document.dispatchEvent(ev);
};

export const TafelGesten = () => {
  const api = useExcalidrawAPI();
  const [hud, setHud] = useState("");
  const hudT = useRef(0);
  const showHud = (t: string) => {
    setHud(t);
    window.clearTimeout(hudT.current);
    hudT.current = window.setTimeout(() => setHud(""), 700);
  };

  // ---------- 2/3-Finger-Tippen ----------
  useEffect(() => {
    if (!api) {
      return;
    }
    let lastPenAt = -1e9;
    const PALM = 42;
    type G = {
      t0: number;
      lastDown: number;
      firstUp: number;
      maxN: number;
      start: Map<number, [number, number]>;
      moved: number;
      palm: boolean;
      dist: number;
      view: { scrollX: number; scrollY: number; zoom: any };
    };
    let g: G | null = null;
    const onCanvas = (t: EventTarget | null) =>
      !!(t as HTMLElement)?.closest?.(".excalidraw") &&
      (t as HTMLElement).tagName === "CANVAS";
    const pen = (e: PointerEvent) => {
      if (e.pointerType === "pen") {
        lastPenAt = performance.now();
      }
    };
    const ts = (e: TouchEvent) => {
      const fingers = Array.from(e.touches).filter(
        (t) => (t as any).touchType !== "stylus",
      );
      if (!fingers.length || !onCanvas(e.target)) {
        return;
      }
      const now = performance.now();
      if (!g) {
        const st = api.getAppState();
        g = {
          t0: now,
          lastDown: now,
          firstUp: 0,
          maxN: 0,
          start: new Map(),
          moved: 0,
          palm: false,
          dist: 0,
          view: { scrollX: st.scrollX, scrollY: st.scrollY, zoom: st.zoom },
        };
      }
      g.lastDown = now;
      for (const t of fingers) {
        if (!g.start.has(t.identifier)) {
          g.start.set(t.identifier, [t.clientX, t.clientY]);
        }
        if ((t.radiusX || 0) * 2 > PALM || (t.radiusY || 0) * 2 > PALM) {
          g.palm = true;
        }
      }
      g.maxN = Math.max(g.maxN, fingers.length);
      if (fingers.length === 2) {
        g.dist = Math.hypot(
          fingers[0].clientX - fingers[1].clientX,
          fingers[0].clientY - fingers[1].clientY,
        );
      }
    };
    const tm = (e: TouchEvent) => {
      if (!g) {
        return;
      }
      for (const t of Array.from(e.touches)) {
        const s = g.start.get(t.identifier);
        if (s) {
          g.moved = Math.max(g.moved, Math.hypot(t.clientX - s[0], t.clientY - s[1]));
        }
      }
    };
    const te = (e: TouchEvent) => {
      if (!g) {
        return;
      }
      const now = performance.now();
      if (!g.firstUp) {
        g.firstUp = now;
      }
      const left = Array.from(e.touches).filter(
        (t) => (t as any).touchType !== "stylus",
      ).length;
      if (left > 0) {
        return;
      }
      const G0 = g;
      g = null;
      const shortTap = now - G0.t0 < 350 && G0.moved < 12 && G0.maxN >= 2;
      if (!shortTap) {
        return;
      }
      // kurzes Mehrfinger-Tippen soll die Ansicht nicht verschieben/zoomen
      api.updateScene({ appState: G0.view as any, captureUpdate: CaptureUpdateAction.NEVER });
      const real =
        G0.maxN >= 2 &&
        G0.maxN <= 3 &&
        !G0.palm &&
        now - G0.t0 <= 300 &&
        G0.moved <= 10 &&
        G0.lastDown - G0.t0 <= 110 &&
        now - G0.firstUp <= 150 &&
        now - lastPenAt >= 600 &&
        G0.t0 - lastPenAt >= 600 &&
        !(G0.maxN === 2 && (G0.dist < 22 || G0.dist > 480));
      if (!real || !gestenSettings.tapUndo) {
        return;
      }
      if (G0.maxN === 2) {
        sendKey(false);
        showHud("↶ Rückgängig");
      } else {
        sendKey(true);
        showHud("↷ Wiederholen");
      }
    };
    window.addEventListener("pointerdown", pen, true);
    window.addEventListener("pointerup", pen, true);
    window.addEventListener("touchstart", ts, { capture: true, passive: true });
    window.addEventListener("touchmove", tm, { capture: true, passive: true });
    window.addEventListener("touchend", te, { capture: true, passive: true });
    window.addEventListener("touchcancel", te, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", pen, true);
      window.removeEventListener("pointerup", pen, true);
      window.removeEventListener("touchstart", ts, true);
      window.removeEventListener("touchmove", tm, true);
      window.removeEventListener("touchend", te, true);
      window.removeEventListener("touchcancel", te, true);
    };
  }, [api]);

  // ---------- Durchkritzeln ----------
  useEffect(() => {
    if (!api) {
      return;
    }
    let downAt = 0;
    const offDown = api.onPointerDown((tool) => {
      if (tool.type === "freedraw") {
        downAt = Date.now() - 20;
      }
    });
    const offUp = api.onPointerUp((tool) => {
      if (tool.type !== "freedraw" || !gestenSettings.scribble) {
        return;
      }
      // nach dem Abschluss des Strichs prüfen
      window.setTimeout(() => {
        const all = api.getSceneElementsIncludingDeleted();
        // der gerade geschriebene Strich = jüngster Freihandstrich seit dem Aufsetzen
        let s: any = null;
        for (const e of all) {
          if (e.type === "freedraw" && !e.isDeleted && e.updated >= downAt && (!s || e.updated >= s.updated)) {
            s = e;
          }
        }
        if (!s || s.customData?.pen === "marker") {
          return;
        }
        const hits = scribbleTargets(s, all);
        if (!hits) {
          return;
        }
        const ids = new Set(hits.map((h: any) => h.id));
        // 1) Gekritzel still entfernen (kein eigener Rückgängig-Schritt)
        api.updateScene({
          elements: all.map((e) => (e.id === s.id ? bump(e) : e)),
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        // 2) Überkritzeltes löschen – ein Rückgängig holt es zurück
        api.updateScene({
          elements: api
            .getSceneElementsIncludingDeleted()
            .map((e) =>
              ids.has(e.id) ? bump(e) : e,
            ),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        showHud("Weggekritzelt");
      }, 0);
    });
    return () => {
      offDown();
      offUp();
    };
  }, [api]);

  return (
    <>
      {hud ? (
        <div className="tafel-hud" role="status">
          {hud}
        </div>
      ) : null}
      <TafelStiftTest />
    </>
  );
};

/** Stift-Test: zeigt, was der Browser vom Stift wirklich meldet (zum Finden von Erkennungsfehlern). */
export const stiftTest = {
  on: /[?&]stifttest/.test(window.location.search),
  set: (_on: boolean) => {},
};
const TafelStiftTest = () => {
  const [on, setOn] = useState(stiftTest.on);
  const [log, setLog] = useState<string[]>([]);
  stiftTest.set = (v: boolean) => {
    stiftTest.on = v;
    setOn(v);
  };
  useEffect(() => {
    if (!on) {
      return;
    }
    const t0 = performance.now();
    let lastMove = "";
    const add = (e: PointerEvent | TouchEvent) => {
      const time = ((performance.now() - t0) / 1000).toFixed(2);
      let line: string;
      if ("pointerType" in e) {
        const tgt = (e.target as HTMLElement)?.tagName?.toLowerCase();
        line = `${time} ${e.type.replace("pointer", "")} ${e.pointerType} id${e.pointerId} druck=${e.pressure.toFixed(2)} tasten=${e.buttons} ${tgt}`;
        if (e.type === "pointermove") {
          // Bewegungen zusammenfassen
          const k = `${e.pointerType}${e.buttons}${e.pressure > 0}`;
          if (k === lastMove) {
            return;
          }
          lastMove = k;
        } else {
          lastMove = "";
        }
      } else {
        line = `${time} ${e.type} ${Array.from(e.touches)
          .map((t) => (t as any).touchType || "finger")
          .join(",")} (${e.touches.length})`;
      }
      setLog((l) => [line, ...l].slice(0, 16));
    };
    const evs = ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchend", "touchcancel"];
    evs.forEach((n) => window.addEventListener(n, add as any, { capture: true, passive: true }));
    return () => evs.forEach((n) => window.removeEventListener(n, add as any, true));
  }, [on]);
  if (!on) {
    return null;
  }
  return (
    <div className="tafel-stifttest">
      <b>Stift-Test</b>
      <button type="button" onClick={() => stiftTest.set(false)}>
        Schließen
      </button>
      <pre>{log.join(String.fromCharCode(10))}</pre>
    </div>
  );
};
