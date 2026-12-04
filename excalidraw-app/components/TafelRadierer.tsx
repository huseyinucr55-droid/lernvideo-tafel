// Lernvideo-Tafel: Radierer mit drei Arten
// - Strich: ganzer Strich weg (Excalidraws eigener Radierer)
// - Präzise: nur die berührte Stelle wird weggeradiert, der Rest des Strichs bleibt
// - Lasso: umkreisen – alles darin wird gelöscht
import { useEffect, useRef, useState } from "react";

import { CaptureUpdateAction, useExcalidrawAPI } from "@excalidraw/excalidraw";
import {
  randomId,
  randomInteger,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";

import "./TafelRadierer.scss";

type Mode = "strich" | "praezise" | "lasso";
type Pt = [number, number];
const KEY = "lernvideo-tafel-radierer";
const SIZES: [number, string][] = [
  [6, "Klein"],
  [14, "Mittel"],
  [28, "Groß"],
];

const load = (): { mode: Mode; size: number } => {
  try {
    return { mode: "strich", size: 14, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { mode: "strich", size: 14 };
  }
};

const bumpDeleted = (e: any) => ({
  ...e,
  isDeleted: true,
  version: e.version + 1,
  versionNonce: randomInteger(),
  updated: Date.now(),
});

/** Teilstück eines Freihandstrichs als eigener Strich (gleiche Stift-Art, Farbe, Stärke) */
const piece = (el: any, from: number, to: number) => {
  const pts = el.points.slice(from, to + 1);
  const [ox, oy] = pts[0];
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  const local = pts.map(([x, y]: number[]) => {
    const p = [x - ox, y - oy];
    x0 = Math.min(x0, p[0]);
    y0 = Math.min(y0, p[1]);
    x1 = Math.max(x1, p[0]);
    y1 = Math.max(y1, p[1]);
    return p;
  });
  return {
    ...el,
    id: randomId(),
    x: el.x + ox,
    y: el.y + oy,
    points: local,
    pressures: el.pressures?.length ? el.pressures.slice(from, to + 1) : [],
    width: x1 - x0,
    height: y1 - y0,
    seed: randomInteger(),
    version: 1,
    versionNonce: randomInteger(),
    updated: Date.now(),
    groupIds: [...(el.groupIds || [])],
    boundElements: null,
  };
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

export const TafelRadierer = () => {
  const api = useExcalidrawAPI();
  const [st, setSt] = useState(load);
  const stRef = useRef(st);
  stRef.current = st;
  const [aktiv, setAktiv] = useState(false);
  const [lasso, setLasso] = useState<Pt[] | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const save = (n: { mode: Mode; size: number }) => {
    setSt(n);
    try {
      localStorage.setItem(KEY, JSON.stringify(n));
    } catch {}
  };

  useEffect(() => {
    if (!api) {
      return;
    }
    const upd = (tool: string) => {
      const on = tool === "eraser";
      setAktiv(on);
      document.documentElement.classList.toggle("tafel-radieren", on);
    };
    upd(api.getAppState().activeTool.type);
    return api.onChange((_e, app) => upd(app.activeTool.type));
  }, [api]);

  // eigene Behandlung für „Präzise“ und „Lasso“
  useEffect(() => {
    if (!api || !aktiv) {
      return;
    }
    let drag: {
      id: number;
      mode: Mode;
      path: Pt[];
      last: Pt | null;
      changed: boolean;
    } | null = null;
    const onCanvas = (t: EventTarget | null) =>
      (t as HTMLElement)?.tagName === "CANVAS" &&
      !!(t as HTMLElement).closest(".excalidraw");
    const toScene = (e: PointerEvent): Pt => {
      const s = viewportCoordsToSceneCoords(e, api.getAppState() as any);
      return [s.x, s.y];
    };
    const ring = (e: PointerEvent | null) => {
      const r = ringRef.current;
      if (!r) {
        return;
      }
      if (!e || stRef.current.mode !== "praezise") {
        r.style.display = "none";
        return;
      }
      const d = stRef.current.size * 2;
      r.style.display = "block";
      r.style.width = r.style.height = d + "px";
      r.style.transform = `translate(${e.clientX - d / 2}px,${e.clientY - d / 2}px)`;
    };

    /** radiert präzise zwischen a und b (Szenenkoordinaten) */
    const touched = new Set<string>();
    const eraseAt = (a: Pt, b: Pt) => {
      const zoom = api.getAppState().zoom.value;
      const r = stRef.current.size / zoom;
      const all = api.getSceneElementsIncludingDeleted();
      const out: any[] = [];
      let changed = false;
      const hit = (x: number, y: number) => {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = dx * dx + dy * dy;
        const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
        return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= r;
      };
      const minX = Math.min(a[0], b[0]) - r;
      const maxX = Math.max(a[0], b[0]) + r;
      const minY = Math.min(a[1], b[1]) - r;
      const maxY = Math.max(a[1], b[1]) + r;
      for (const el of all as any[]) {
        if (el.isDeleted || el.locked) {
          out.push(el);
          continue;
        }
        const pad = (el.strokeWidth || 1) * 9;
        if (
          el.x - Math.abs(el.width) - pad > maxX ||
          el.x + Math.abs(el.width) + pad < minX ||
          el.y - Math.abs(el.height) - pad > maxY ||
          el.y + Math.abs(el.height) + pad < minY
        ) {
          out.push(el);
          continue;
        }
        if (el.type === "freedraw" && !el.angle) {
          const P = el.points;
          const keep: boolean[] = P.map(([x, y]: number[]) => !hit(el.x + x, el.y + y));
          if (keep.every(Boolean)) {
            out.push(el);
            continue;
          }
          changed = true;
          touched.add(el.id);
          out.push(bumpDeleted(el));
          let start = -1;
          for (let i = 0; i <= P.length; i++) {
            if (i < P.length && keep[i]) {
              if (start < 0) {
                start = i;
              }
            } else if (start >= 0) {
              if (i - 1 - start >= 1) {
                const n = piece(el, start, i - 1);
                touched.add(n.id);
                out.push(n);
              }
              start = -1;
            }
          }
          continue;
        }
        // andere Elemente: bei Berührung der Mitte bzw. eines Punkts ganz entfernen
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const pts: Pt[] = el.points
          ? el.points.map(([x, y]: number[]) => [el.x + x, el.y + y])
          : [[cx, cy]];
        if (pts.some(([x, y]) => hit(x, y))) {
          changed = true;
          touched.add(el.id);
          out.push(bumpDeleted(el));
        } else {
          out.push(el);
        }
      }
      if (changed) {
        api.updateScene({ elements: out, captureUpdate: CaptureUpdateAction.EVENTUALLY });
      }
      return changed;
    };

    const lassoDelete = (path: Pt[]) => {
      if (path.length < 3) {
        return;
      }
      const all = api.getSceneElementsIncludingDeleted();
      let changed = false;
      const out = (all as any[]).map((el) => {
        if (el.isDeleted || el.locked) {
          return el;
        }
        const pts: Pt[] = el.points?.length
          ? el.points.map(([x, y]: number[]) => [el.x + x, el.y + y])
          : [
              [el.x, el.y],
              [el.x + el.width, el.y],
              [el.x, el.y + el.height],
              [el.x + el.width, el.y + el.height],
              [el.x + el.width / 2, el.y + el.height / 2],
            ];
        let n = 0;
        for (const [x, y] of pts) {
          if (inPoly(x, y, path)) {
            n++;
          }
        }
        if (n >= Math.max(1, pts.length * 0.6)) {
          changed = true;
          return bumpDeleted(el);
        }
        return el;
      });
      if (changed) {
        api.updateScene({ elements: out, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      }
    };

    const down = (e: PointerEvent) => {
      const mode = stRef.current.mode;
      if (mode === "strich" || !onCanvas(e.target) || e.button > 0) {
        return;
      }
      if (e.pointerType === "touch" && api.getAppState().penDetected) {
        return; // Finger verschieben weiter die Ansicht
      }
      e.preventDefault();
      e.stopPropagation();
      const p = toScene(e);
      touched.clear();
      drag = { id: e.pointerId, mode, path: [p], last: p, changed: false };
      if (mode === "praezise") {
        drag.changed = eraseAt(p, p) || drag.changed;
        ring(e);
      } else {
        setLasso([[e.clientX, e.clientY]]);
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag) {
        if (onCanvas(e.target) && e.pointerType !== "touch") {
          ring(e);
        }
        return;
      }
      if (e.pointerId !== drag.id) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const evs = (e as any).getCoalescedEvents?.() || [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = toScene(ev);
        if (drag.mode === "praezise") {
          drag.changed = eraseAt(drag.last || p, p) || drag.changed;
        } else {
          drag.path.push(p);
        }
        drag.last = p;
      }
      if (drag.mode === "praezise") {
        ring(e);
      } else {
        setLasso((l) => [...(l || []), [e.clientX, e.clientY]]);
      }
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const d = drag;
      drag = null;
      if (d.mode === "lasso") {
        lassoDelete(d.path);
        setLasso(null);
      } else if (d.changed) {
        // ein Radier-Zug = ein Rückgängig-Schritt
        api.updateScene({
          elements: api.getSceneElementsIncludingDeleted().map((el: any) =>
            touched.has(el.id)
              ? { ...el, version: el.version + 1, versionNonce: randomInteger() }
              : el,
          ),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        touched.clear();
      }
      if (e.pointerType !== "mouse") {
        ring(null);
      }
    };
    const leave = () => ring(null);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    document.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      document.removeEventListener("pointerleave", leave);
      ring(null);
      setLasso(null);
    };
  }, [api, aktiv]);

  if (!aktiv) {
    return null;
  }
  return (
    <>
      <div className="tafel-radierer" role="toolbar" aria-label="Radierer">
        {(
          [
            ["strich", "Strich"],
            ["praezise", "Präzise"],
            ["lasso", "Lasso"],
          ] as [Mode, string][]
        ).map(([m, name]) => (
          <button
            key={m}
            type="button"
            data-testid={`radierer-${m}`}
            className={"tafel-toggle" + (st.mode === m ? " is-on" : "")}
            aria-pressed={st.mode === m}
            onClick={() => save({ ...st, mode: m })}
          >
            {name}
          </button>
        ))}
        {st.mode === "praezise" && (
          <>
            <span className="tafel-sep" />
            {SIZES.map(([s, name]) => (
              <button
                key={s}
                type="button"
                title={name}
                aria-label={"Radierer " + name}
                data-testid={`radierer-groesse-${s}`}
                className={"tafel-width" + (st.size === s ? " is-on" : "")}
                onClick={() => save({ ...st, size: s })}
              >
                <i style={{ width: 4 + s / 2, height: 4 + s / 2 }} />
              </button>
            ))}
          </>
        )}
        <span className="tafel-hint">
          {st.mode === "strich"
            ? "Über einen Strich wischen: ganzer Strich weg"
            : st.mode === "praezise"
            ? "Nur die berührte Stelle wird radiert"
            : "Umkreisen: alles darin wird gelöscht"}
        </span>
      </div>
      <div ref={ringRef} className="tafel-radier-ring" aria-hidden="true" />
      {lasso && lasso.length > 1 && (
        <svg className="tafel-lasso" aria-hidden="true">
          <polygon points={lasso.map((p) => p.join(",")).join(" ")} />
        </svg>
      )}
    </>
  );
};
